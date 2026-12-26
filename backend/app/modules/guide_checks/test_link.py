"""Temporary links that open only the practice tours (made-up data, no sign-in)."""
import hashlib
import hmac
import time

from app.core.config import get_settings
from app.core.deps import Principal
from app.core.errors import AppError, Forbidden
from app.modules.audit import service as audit

LIFETIME_SECONDS = 3600


def _sign(payload: str) -> str:
    key = hmac.new(get_settings().secret_key.encode(), b"nest:guide-test-link:v1", hashlib.sha256)
    return hmac.new(key.digest(), payload.encode(), hashlib.sha256).hexdigest()


async def create(principal: Principal, app: str, code: str) -> dict:
    from app.modules.mail.totp import verify_code_or_recovery

    if not await verify_code_or_recovery(principal.user_id, code):
        raise Forbidden("Authenticator code is invalid.")
    settings = get_settings()
    origin = settings.admin_url if app == "admin" else settings.nurse_frontend_url
    if not origin or len(settings.secret_key) < 32:
        message = f"Test links are not set up for the {app} app."
        raise AppError("guide_link_not_set_up", message, 409)
    expires = int(time.time()) + LIFETIME_SECONDS
    payload = f"{app}.{expires}"
    await audit.record(principal, "guide.test_link_created", "guide_check", app, app)
    url = f"{origin.rstrip('/')}/practice-test#{payload}.{_sign(payload)}"
    return {"url": url, "expires_at": expires}


def check(token: str) -> dict:
    try:
        app, expires, signature = token.split(".")
        ok = hmac.compare_digest(signature.encode(), _sign(f"{app}.{expires}").encode())
        if ok and len(get_settings().secret_key) >= 32 and int(expires) > time.time():
            return {"app": app, "expires_at": int(expires)}
    except ValueError:
        pass
    raise Forbidden("This test link has expired or is not valid.")
