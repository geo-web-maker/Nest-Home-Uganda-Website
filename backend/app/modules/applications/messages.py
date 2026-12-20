"""Messages sent to applicants when their application moves. Email and SMS, never blocking."""

import logging

from app.core.email_layout import SUPPORT_PHONE, render_branded_email
from app.modules.applications.models import Application, Stage
from app.modules.notifications.config import load_config
from app.modules.notifications.providers import get_email_provider, get_sms_provider
from app.modules.notifications.service import send_sms
from app.modules.settings.service import public_site

log = logging.getLogger(__name__)

# Every applicant email (automatic stage messages and custom ones written in the admin) is sent from
# this shared mailbox on the company domain, so staff see the sent copies and replies in one place.
CAREER_MAILBOX = "career"
CAREER_NAME = "Bloomwell Careers"

SUBJECTS: dict[str, str] = {
    "received": "We have your application",
    "shortlisted": "You have been shortlisted",
    "interview": "Your interview",
    "checks": "We are checking your details",
    "offer": "Your job offer",
    "hired": "Welcome to the team",
    "declined": "About your application",
}
_SMS: dict[str, str] = {
    "received": "we have your application for {role}.",
    "shortlisted": "you have been shortlisted for {role}. We will contact you about the next step.",
    "checks": "we are now checking your details for {role}.",
    "offer": "we have sent your offer for {role} to your email.",
    "hired": "welcome to the team! Check your email for your next steps.",
    "declined": "thank you for applying for {role}. We will not be taking your application further.",
}


async def sender_address() -> str:
    """The address applicants see, for the admin preview. Empty when system mail is off."""
    try:
        from app.modules.mail.settings_service import get_value

        domain = str(await get_value("mail.domain") or "").strip().lower()
    except Exception:
        log.warning("could not read the mail domain", exc_info=True)
        return ""
    return f"{CAREER_MAILBOX}@{domain}" if domain else ""


async def contacts() -> tuple[str, str]:
    """The official phone and WhatsApp numbers from the site settings."""
    try:
        business = (await public_site("en")).model_dump().get("business") or {}
    except Exception:
        log.warning("could not read the business numbers", exc_info=True)
        business = {}
    phone = business.get("phone") or SUPPORT_PHONE
    return phone, business.get("whatsapp") or phone


def default_message(doc: Application, stage: Stage, location: str = "", when: str = "") -> str:
    """The editable body of the email, without the greeting and contact lines."""
    role = doc.job_title_snapshot or "the role you applied for"
    if stage == "interview":
        if location and when:
            detail = f"Time: {when}\nLocation: {location}"
        elif location:
            detail = f"Location: {location}\nThe time will be communicated to you."
        elif when:
            detail = f"Time: {when}\nThe location will be communicated to you."
        else:
            detail = "The time and location will be communicated to you."
        return f"We would like to interview you for {role}.\n{detail}"
    return {
        "received": f"Thank you for applying for {role}. We have received your application and CV.",
        "shortlisted": f"Good news: you have been shortlisted for {role}. We will contact you about the next step.",
        "checks": f"We are now checking your documents and references for {role}.",
        "offer": (
            f"We are pleased to offer you the position of {role}.\n"
            f"Start date: {when or 'to be agreed'}\nPay and terms: to be discussed\n"
            "Please let us know whether you accept."
        ),
        "hired": (
            f"Welcome to the team as {role}. If this is your first account with us, "
            "you will get a separate link to set your password."
        ),
        "declined": f"Thank you for applying for {role}. We will not be taking your application further this time.",
    }[stage]


async def sms_text(doc: Application, stage: Stage, location: str = "", when: str = "") -> str:
    phone, _ = await contacts()
    first = (doc.name.split() or ["there"])[0]
    if stage == "interview":
        where = " ".join(part for part in (when, f"at {location}" if location else "") if part)
        body = f"interview invitation: {where}." if where else "you are invited to an interview. Details will be communicated."
    else:
        body = _SMS[stage].format(role=doc.job_title_snapshot or "the role")
    return f"Bloomwell: Hello {first}, {body} Questions: {phone}"


async def notify(doc: Application, stage: Stage, *, message: str = "", location: str = "", when: str = "") -> str:
    """Send both channels and return a line for the timeline."""
    body = message.strip() or default_message(doc, stage, location, when)
    phone, whatsapp = await contacts()
    reply = f"You can reply through our official number {phone} or on WhatsApp {whatsapp}."
    first = (doc.name.split() or ["there"])[0]
    try:
        html, text = render_branded_email(
            heading=SUBJECTS[stage],
            paragraphs=f"Hello {first},\n{body}\n{reply}",
            footer_reason="You received this because you applied to work with Bloomwell Home Care.",
        )
        result = await get_email_provider().send(
            [doc.email], SUBJECTS[stage], html, text, from_address=CAREER_MAILBOX, from_name=CAREER_NAME,
        )
        emailed = result.ok
    except Exception:
        log.exception("application email failed")
        emailed = False
    try:
        texted = await send_sms(
            get_sms_provider(), await load_config(), to=doc.phone_e164,
            text=await sms_text(doc, stage, location, when), audience="visitor",
            template=f"application_{stage}", enquiry=None,
        )  # fmt: skip
    except Exception:
        log.exception("application SMS failed")
        texted = False
    return f"Email {'sent' if emailed else 'FAILED'}, SMS {'sent' if texted else 'FAILED'} ({stage})"
