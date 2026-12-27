"""Login, refresh-token rotation and the scope-change rules (12.5)."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from app.core.config import get_settings
from app.core.deps import Principal
from app.core.errors import Conflict, Forbidden, RateLimited, Unauthorised, ValidationFailed
from app.core.security import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    hash_password,
    hash_token,
    new_opaque_token,
    password_needs_rehash,
    verify_password,
)
from app.modules.audit import service as audit
from app.modules.auth import devices
from app.modules.auth import repository as repo
from app.modules.auth.models import RefreshToken, User
from app.modules.auth.scopes import ALL_SCOPE_IDS, SUPERADMIN_ONLY_SCOPES

MAX_FAILED_LOGINS = 5
FAILURE_WINDOW = timedelta(minutes=15)
LOCK_DURATION = timedelta(minutes=15)
BAD_CREDENTIALS = "Incorrect email or password."


TEMP_LINK_MINUTES = 30  # how long a temp-password user has to choose their own password


@dataclass(frozen=True)
class PasswordChangeRequired:
    """The temporary password was right, but no session is issued until a real one is chosen."""

    token: str  # one-time set-password token, redeemed at /auth/set-password or /auth/accept-invite
    purpose: str  # "invite" (first sign-in) or "reset"
    expires_in: int  # seconds


@dataclass(frozen=True)
class DeviceCodeRequired:
    """The password was right but the device is new: no session until the code is entered."""

    sent_to: str


@dataclass(frozen=True)
class Session:
    access_token: str
    expires_in: int
    refresh_token: str
    csrf_token: str
    user: User


def _principal(user: User) -> Principal:
    return Principal(str(user.id), frozenset(user.scopes) | frozenset({"mail:use"}), user.is_superadmin)


def hash_device(device_id: str | None) -> str | None:
    """The server keeps only a hash of the device id. A missing or malformed id means "not bound"."""
    value = (device_id or "").strip()
    if not 16 <= len(value) <= 128:
        return None
    return hash_token("device:" + value)


async def _issue_session(
    user: User,
    user_agent: str | None,
    now: datetime,
    device_hash: str | None = None,
    family_id: str | None = None,
) -> Session:
    access, expires_in = create_access_token(str(user.id), sorted(set(user.scopes) | {"mail:use"}), user.is_superadmin, now)
    raw = new_opaque_token()
    await RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw),
        expires_at=now + timedelta(days=get_settings().refresh_token_days),
        user_agent=(user_agent or "")[:200] or None,
        family_id=family_id or new_opaque_token()[:24],
        device_hash=device_hash,
    ).insert()
    return Session(access, expires_in, raw, new_opaque_token(), user)


async def login(
    email: str,
    password: str,
    ip_hash: str,
    user_agent: str | None,
    now: datetime | None = None,
    device_id: str | None = None,
    device_code: str | None = None,
    device_kind: str = "browser",
) -> Session | PasswordChangeRequired | DeviceCodeRequired:
    now = now or datetime.now(UTC)
    from app.core.phone import normalise_e164
    from app.modules.settings.care_env import env_value
    from app.modules.settings.models import SiteSetting

    identifier = email.strip()
    setting = await SiteSetting.find_one(SiteSetting.key == "auth.login_identifier")
    login_mode = (
        setting.value
        if setting and setting.value in {"email", "phone", "either"}
        else (env_value("auth.login_identifier") or "either")
    )
    is_email = "@" in identifier
    if login_mode == "email" and not is_email:
        user = None
    elif login_mode == "phone" and is_email:
        user = None
    elif is_email:
        user = await repo.user_by_email(identifier)
    else:
        normalized = normalise_e164(identifier)
        user = await repo.user_by_phone(normalized) if normalized else None
    if user is None:
        verify_password(password, DUMMY_PASSWORD_HASH)  # same cost as a real check
        await audit.record(None, "auth.login_failed", "user", None, None, ip_hash=ip_hash)
        raise Unauthorised(BAD_CREDENTIALS)

    if user.is_test:
        # Test accounts open only while the master switch is on, and never through a temporary password.
        from app.core import sandbox

        if not await sandbox.master_enabled() or user.temp_password_expires_at:
            verify_password(password, DUMMY_PASSWORD_HASH)
            raise Unauthorised(BAD_CREDENTIALS)

    if user.locked_until and user.locked_until > now:
        raise RateLimited(int((user.locked_until - now).total_seconds()) + 1)

    temp_expired = bool(user.temp_password_expires_at and user.temp_password_expires_at <= now)
    if not verify_password(password, user.password_hash) or not user.is_active or temp_expired:
        if user.last_failed_at and now - user.last_failed_at > FAILURE_WINDOW:
            user.failed_logins = 0
        user.failed_logins += 1
        user.last_failed_at = now
        if user.failed_logins >= MAX_FAILED_LOGINS:
            user.locked_until = now + LOCK_DURATION
            user.failed_logins = 0
        await user.save()
        await audit.record(
            _principal(user), "auth.login_failed", "user", str(user.id), user.email, ip_hash=ip_hash
        )
        raise Unauthorised(BAD_CREDENTIALS)

    if user.totp_secret:
        # TOTP verification is not built yet. Fail closed rather than skip the second step.
        raise Forbidden("Two-step sign-in is not available yet. Ask a superadmin for help.")

    user.failed_logins = 0
    user.last_failed_at = None
    user.locked_until = None

    if user.temp_password_expires_at:
        # A staff-issued temporary password (invite or reset) only opens the "choose your own
        # password" step. No session, no last_login_at: the account stays "invited" until then.
        from app.modules.users import service as users_service

        purpose = "reset" if user.invite_accepted_at else "invite"
        token = await users_service._issue_link(user, now, TEMP_LINK_MINUTES, purpose=purpose)
        await user.save()
        await audit.record(
            _principal(user), "auth.temp_password_login", "user", str(user.id), user.email,
            ip_hash=ip_hash,
        )  # fmt: skip
        return PasswordChangeRequired(token, purpose, TEMP_LINK_MINUTES * 60)

    device_hash = hash_device(device_id)
    if not user.is_test:  # sandbox accounts cannot receive real messages
        if get_settings().login_device_approval:
            device_hash = devices.require_device_id(device_hash)
            if device_code:
                await devices.check_code(user, device_hash, device_code, user_agent, now, device_kind)
            elif not await devices.recognise(user, device_hash, user_agent, now, device_kind):
                await user.save()
                return DeviceCodeRequired(await devices.send_code(user, device_hash, now))
        elif device_hash:
            await devices.recognise(user, device_hash, user_agent, now, device_kind)  # learn devices, block nothing

    user.last_login_at = now
    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    await user.save()
    await audit.record(
        _principal(user), "auth.login", "user", str(user.id), user.email, ip_hash=ip_hash
    )
    return await _issue_session(user, user_agent, now, device_hash=device_hash)


async def _end_sign_in(stored, now: datetime) -> None:
    """A token that must not be used ends its own sign-in. Old tokens without a family still end every session."""
    family = getattr(stored, "family_id", None)
    if family:
        await repo.revoke_family(stored.user_id, family, now)
    else:
        await repo.revoke_all_for_user(stored.user_id, now)


async def _recover_lost_reply(stored, now: datetime) -> bool:
    """The same device presents a token it already rotated, and nothing used the replacement yet.

    That is a refresh reply that never arrived (a dropped connection, the app closed mid-refresh), not theft.
    The unused replacement is retired and the device gets a fresh session.
    """
    successor_hash = getattr(stored, "replaced_by", None)
    if not getattr(stored, "device_hash", None) or not successor_hash or stored.expires_at <= now:
        return False
    successor = await repo.refresh_token_by_hash(successor_hash)
    if successor is None or successor.revoked_at is not None or successor.expires_at <= now:
        return False
    return await repo.revoke_if_active(successor_hash, now)


async def refresh(
    raw_token: str, user_agent: str | None, now: datetime | None = None, device_id: str | None = None
) -> Session:
    """Rotate: the old token is revoked, a new one issued, scopes re-read from the database.

    Presenting an already-revoked token means it may have been stolen, so every
    session of that user is ended.
    """
    now = now or datetime.now(UTC)
    token_hash = hash_token(raw_token)
    stored = await repo.refresh_token_by_hash(token_hash)
    if stored is None:
        raise Unauthorised()
    cfg = get_settings()
    device_hash = hash_device(device_id)
    bound = getattr(stored, "device_hash", None)
    if bound and bound != device_hash:
        # A token only works on the device that signed in. Anywhere else it is refused and that sign-in ends.
        await _end_sign_in(stored, now)
        raise Unauthorised()
    rotated = stored.revoked_at is None and await repo.rotate_if_active(token_hash, now)
    if not rotated:
        # A token rotated a moment ago is usually a lost reply or a parallel request, not theft.
        # Inside the grace window it gets a fresh session; anything older ends every session of the user.
        graced = stored.expires_at > now and await repo.claim_grace_reuse(
            token_hash, now, cfg.refresh_grace_seconds, cfg.refresh_grace_max_reuses
        )
        if not graced and not await _recover_lost_reply(stored, now):
            await _end_sign_in(stored, now)
            raise Unauthorised()
    if stored.expires_at <= now:
        raise Unauthorised()
    user = await repo.user_by_id(str(stored.user_id))
    if user is None or not user.is_active:
        await repo.revoke_all_for_user(stored.user_id, now)
        raise Unauthorised()
    if device_hash and not bound:
        await repo.bind_device(token_hash, device_hash)
    session = await _issue_session(
        user, user_agent, now, device_hash=device_hash or bound, family_id=getattr(stored, "family_id", None)
    )
    await repo.link_successor(token_hash, hash_token(session.refresh_token))
    return session


async def logout(raw_token: str | None) -> None:
    if raw_token:
        await repo.revoke_if_active(hash_token(raw_token), datetime.now(UTC))


async def sign_out_user(user: User) -> None:
    """Used when a user's scopes change, or on 'force sign-out'."""
    await repo.revoke_all_for_user(user.id, datetime.now(UTC))


async def get_active_user(user_id: str) -> User:
    user = await repo.user_by_id(user_id)
    if user is None or not user.is_active:
        raise Unauthorised()
    return user


# ---- Scope-change rules (BUILDER_INSTRUCTIONS 12.5). Pure, so they are easy to test. ----


def validate_scope_change(
    actor: Principal,
    *,
    target_user_id: str | None,
    current_scopes: set[str],
    current_is_superadmin: bool,
    new_scopes: set[str],
    new_is_superadmin: bool,
) -> None:
    """Raise if `actor` may not change a user from the current to the new access.

    `target_user_id` is None when inviting a new user (nothing to compare with).
    """
    unknown = new_scopes - ALL_SCOPE_IDS
    if unknown:
        raise ValidationFailed("Unknown scope.", {"scopes": ", ".join(sorted(unknown))})
    if not actor.has("users:write"):
        raise Forbidden()
    if target_user_id is not None and target_user_id == actor.user_id:
        raise Forbidden("You cannot change your own access.")
    if new_is_superadmin != current_is_superadmin and not actor.is_superadmin:
        raise Forbidden("Only a superadmin can change superadmin status.")
    if actor.is_superadmin:
        return
    changed = new_scopes ^ current_scopes
    if changed & SUPERADMIN_ONLY_SCOPES:
        raise Forbidden("Only a superadmin can grant or remove this access.")
    not_held = {s for s in changed if not actor.has(s)}
    if not_held:
        raise Forbidden("You can only grant or remove access that you hold yourself.")


def ensure_not_last_superadmin(
    active_superadmins: int, *, was_superadmin: bool, stays_active_superadmin: bool
) -> None:
    """The last active superadmin cannot be deactivated, demoted or deleted."""
    if was_superadmin and not stays_active_superadmin and active_superadmins <= 1:
        raise Conflict("The last superadmin cannot be removed or demoted.")
