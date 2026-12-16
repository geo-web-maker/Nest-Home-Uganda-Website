"""Give a hired applicant a nurse account, without ever duplicating an existing one."""

import logging

from app.core.deps import Principal
from app.modules.applications.models import Application
from app.modules.auth import repository as auth_repo
from app.modules.users import service as users
from app.modules.users.schemas import UserInvite

log = logging.getLogger(__name__)


async def create_nurse_account(principal: Principal, doc: Application, ip_hash: str | None) -> str:
    existing = await auth_repo.user_by_email(doc.email.lower()) or await auth_repo.user_by_phone(doc.phone_e164)
    if existing is not None:
        return "Already a user: no new account. Change their access under Users."
    if not (getattr(principal, "is_superadmin", False) or "users:write" in principal.scopes):
        return "Account not created: ask someone who can manage users to invite them."
    try:
        await users.invite(
            principal,
            UserInvite(
                name=doc.name[:80], email=doc.email, phone=doc.phone_e164,
                preset="nurse", kind="nurse", reach="own", delivery=["email", "sms"],
            ),
            ip_hash,
        )  # fmt: skip
    except Exception:
        log.exception("could not create the nurse account")
        return "Account not created automatically: invite them under Users."
    return "Nurse account created and set-password link sent"
