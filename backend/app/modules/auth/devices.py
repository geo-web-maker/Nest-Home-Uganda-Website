"""New-device check at sign-in.

The first two app installs and the first two browsers an account ever uses are trusted on the
password alone. Any later one,
or one the owner removed, needs a code sent to the owner's email (and phone, if set).
"""

import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta

from beanie import PydanticObjectId

from app.core.config import get_settings
from app.core.errors import AppError, Forbidden, ValidationFailed
from app.modules.auth.models import DeviceCode, RefreshToken, TrustedDevice, User

log = logging.getLogger("app.auth.devices")

FREE_DEVICES = 2  # per kind
CODE_MINUTES = 10
RESEND_SECONDS = 60
MAX_ATTEMPTS = 5


def _code_hash(user_id, device_hash: str, code: str) -> str:
    key = get_settings().secret_key.encode()
    return hmac.new(key, f"device:{user_id}:{device_hash}:{code}".encode(), hashlib.sha256).hexdigest()


async def _find(user_id, device_hash: str) -> TrustedDevice | None:
    return await TrustedDevice.find_one(
        TrustedDevice.user_id == user_id, TrustedDevice.device_hash == device_hash
    )


async def trust(user: User, device_hash: str, user_agent: str | None, now: datetime, kind: str) -> None:
    row = await _find(user.id, device_hash)
    if row is None:
        await TrustedDevice(
            user_id=user.id, device_hash=device_hash, kind=kind, label=(user_agent or "")[:200] or None, last_seen_at=now
        ).insert()
        return
    row.revoked_at = None
    row.last_seen_at = now
    await row.save()


async def recognise(user: User, device_hash: str, user_agent: str | None, now: datetime, kind: str) -> bool:
    """True when the password is enough for this device. Fills the free places as it goes."""
    row = await _find(user.id, device_hash)
    if row is None:
        used = TrustedDevice.find(TrustedDevice.user_id == user.id, TrustedDevice.kind == kind)
        if await used.count() >= FREE_DEVICES:
            return False
    elif row.revoked_at is not None:
        return False
    await trust(user, device_hash, user_agent, now, kind)
    return True


async def _deliver(user: User, code: str) -> list[str]:
    """Send by email, and by SMS when there is a number. Returns where it went."""
    from app.core.phone import mask
    from app.modules.notifications.config import load_config
    from app.modules.notifications.providers import get_email_provider, get_sms_provider
    from app.modules.notifications.service import send_sms

    text = (
        f"Bloomwell sign-in code: {code}. It expires in {CODE_MINUTES} minutes. "
        "If you are not signing in on a new device, change your password."
    )
    sent: list[str] = []
    try:
        result = await get_email_provider().send([user.email], "Your sign-in code", f"<p>{text}</p>", text)
        if getattr(result, "ok", True):
            name, _, domain = user.email.partition("@")
            sent.append(f"{name[:2]}***@{domain}")
    except Exception:
        log.exception("could not email the sign-in code")
    if user.phone_e164:
        try:
            if await send_sms(
                get_sms_provider(), await load_config(), to=user.phone_e164, text=text,
                audience="staff", template="device_code", enquiry=None,
            ):
                sent.append(mask(user.phone_e164))
        except Exception:
            log.exception("could not text the sign-in code")
    return sent


async def send_code(user: User, device_hash: str, now: datetime) -> str:
    """Send a fresh code unless one went out in the last minute. Returns a hint for the screen."""
    row = await DeviceCode.find_one(DeviceCode.user_id == user.id, DeviceCode.device_hash == device_hash)
    if row and row.expires_at > now and (now - row.sent_at).total_seconds() < RESEND_SECONDS:
        return "the code already sent to you"
    code = f"{secrets.randbelow(1_000_000):06d}"
    sent = await _deliver(user, code)
    if not sent:
        raise AppError("device_code_unsent", "We could not send your sign-in code. Try again shortly.", 503)
    if row is None:
        row = DeviceCode(
            user_id=user.id, device_hash=device_hash, code_hash="", sent_at=now, expires_at=now
        )
    row.code_hash = _code_hash(user.id, device_hash, code)
    row.sent_at = now
    row.expires_at = now + timedelta(minutes=CODE_MINUTES)
    row.attempts = 0
    await row.save()
    return " and ".join(sent)


async def check_code(
    user: User, device_hash: str, code: str, user_agent: str | None, now: datetime, kind: str
) -> None:
    """Spend one attempt, then trust the device if the code matches. Each code works once."""
    codes = DeviceCode.get_pymongo_collection()
    key = {"user_id": user.id, "device_hash": device_hash}
    live = {**key, "expires_at": {"$gt": now}, "attempts": {"$lt": MAX_ATTEMPTS}}
    row = await codes.find_one_and_update(live, {"$inc": {"attempts": 1}})
    if row and hmac.compare_digest(row["code_hash"], _code_hash(user.id, device_hash, code)):
        if (await codes.delete_one({"_id": row["_id"]})).deleted_count == 1:
            await trust(user, device_hash, user_agent, now, kind)
            return
    raise ValidationFailed("That code is wrong or has expired.", {"device_code": "Wrong or expired code"})


def require_device_id(device_hash: str | None) -> str:
    if device_hash is None:
        raise Forbidden("Update the app, or allow site storage in your browser, then sign in again.")
    return device_hash


async def list_for(user_id: str) -> list[TrustedDevice]:
    rows = await TrustedDevice.find(
        TrustedDevice.user_id == PydanticObjectId(user_id), TrustedDevice.revoked_at == None  # noqa: E711
    ).to_list()
    return sorted(rows, key=lambda r: r.last_seen_at, reverse=True)


async def remove(user_id: str, row_id: str) -> None:
    """The owner removes one of their own devices and ends its sessions."""
    if not PydanticObjectId.is_valid(row_id):
        raise AppError("not_found", "Device not found.", 404)
    row = await TrustedDevice.get(PydanticObjectId(row_id))
    if row is None or str(row.user_id) != user_id:
        raise AppError("not_found", "Device not found.", 404)
    now = datetime.now(UTC)
    row.revoked_at = now
    await row.save()
    await RefreshToken.get_pymongo_collection().update_many(
        {"user_id": row.user_id, "device_hash": row.device_hash, "revoked_at": None},
        {"$set": {"revoked_at": now}},
    )
