"""Cloudflare Turnstile check for public forms. The browser sends the token in a header."""

import logging

import httpx
from fastapi import Header

from app.core.config import get_settings
from app.core.errors import Forbidden

log = logging.getLogger(__name__)
_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


async def require_turnstile(x_turnstile_token: str | None = Header(default=None, max_length=2048)) -> None:
    secret = get_settings().turnstile_secret
    if not secret:
        log.warning("Turnstile secret is not set: public form accepted without a check")
        return
    if not x_turnstile_token:
        raise Forbidden("Complete the security check and try again")
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.post(_VERIFY_URL, data={"secret": secret, "response": x_turnstile_token})
        passed = response.status_code == 200 and response.json().get("success") is True
    except Exception as exc:
        raise Forbidden("The security check is temporarily unavailable") from exc
    if not passed:
        raise Forbidden("The security check could not be verified")


async def require_login_turnstile(x_turnstile_token: str | None = Header(default=None, max_length=2048)) -> None:
    """Browser sign-in only. Off until NEST_LOGIN_TURNSTILE=true, so older web builds keep working."""
    if not get_settings().login_turnstile:
        return
    try:
        await require_turnstile(x_turnstile_token)
    except Forbidden as exc:
        exc.code = "security_check"
        raise
