"""Business rules for applications. Audit calls live here, not in the router.

CVs go to the private bucket under a random key. The only way to read one is a short-lived
signed link, and every link that is issued is audited.
"""

import asyncio
import logging
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from beanie import PydanticObjectId

from app.core.deps import Principal
from app.core.errors import NotFound, ValidationFailed
from app.core.pagination import Page, PageParams
from app.core.phone import normalise_e164
from app.core.storage import Bucket, get_storage
from app.modules.applications import accounts, history, messages
from app.modules.applications import repository as repo
from app.modules.applications import rules
from app.modules.applications.models import (
    Application,
    ApplicationEvent,
    EducationEntry,
    ExperienceEntry,
    Stage,
)
from app.modules.applications.schemas import (
    ApplicationCreate,
    ApplicationDetail,
    ApplicationEventOut,
    ApplicationItem,
    ApplicationReceived,
    MessagePreview,
    ApplicationUpdate,
    CvLink,
    EducationOut,
)
from app.modules.audit import service as audit
from app.modules.auth.models import User
from app.modules.jobs import registration
from app.modules.jobs import repository as jobs_repo

ITEM_TYPE = "application"
GENERIC_FAILURE = "We couldn't send that. Please try WhatsApp or call us."


def _snapshot(doc: Application) -> dict:
    return {"stage": doc.stage, "rating": doc.rating, "decline_reason": doc.decline_reason}


def _uid(principal: Principal) -> str | None:
    return principal.user_id if PydanticObjectId.is_valid(principal.user_id) else None


def to_item(doc: Application) -> ApplicationItem:
    return ApplicationItem(
        id=str(doc.id),
        name=doc.name,
        job_id=str(doc.job_id) if doc.job_id else None,
        job_title=doc.job_title_snapshot or rules.GENERAL_INTEREST,
        experience_years=doc.experience_years,
        stage=doc.stage,
        rating=doc.rating,
        applied_at=doc.created_at,
    )


log = logging.getLogger(__name__)


async def _user_names(events: list[ApplicationEvent]) -> dict[str, str]:
    ids = {PydanticObjectId(e.user_id) for e in events if e.user_id and _valid(e.user_id)}
    if not ids:
        return {}
    users = await User.find({"_id": {"$in": list(ids)}}).to_list()
    return {str(u.id): u.name for u in users}


def _valid(value: str) -> bool:
    return PydanticObjectId.is_valid(value)


async def to_detail(doc: Application) -> ApplicationDetail:
    names = await _user_names(doc.events)
    return ApplicationDetail(
        **to_item(doc).model_dump(),
        phone_e164=doc.phone_e164,
        email=doc.email,
        registration_number=doc.registration_number,
        qualification=doc.qualification,
        area=doc.area,
        availability=doc.availability,
        cover_note=doc.cover_note,
        cv_file_name=doc.cv_file_name,
        cv_available=bool(doc.cv_file_key),
        education=[
            EducationOut(
                **e.model_dump(exclude={"file_key"}),
                level_label=history.LEVEL_LABELS.get(e.level, e.level),
                file_available=bool(e.file_key),
            )
            for e in doc.education
        ],
        experience=doc.experience,
        registration_expiry=doc.registration_expiry,
        registration_file_name=doc.registration_file_name,
        registration_file_available=bool(doc.registration_file_key),
        decline_reason=doc.decline_reason,
        answers={},
        events=[
            ApplicationEventOut(at=e.at, text=e.text, user_name=names.get(e.user_id or ""))
            for e in doc.events
        ],
    )


async def scan_cv(data: bytes) -> bool:
    """Virus scan hook (spec 9.6). Returns False to refuse the file.

    TODO(owner): no scanner is chosen (ClamAV or a provider). Until then every file that passed
    the type and size checks is accepted.
    """
    return True


Upload = tuple[str, bytes]  # file name, bytes
Stored = tuple[str, bytes, str, str]  # key, bytes, mime, display name


def _check_file(upload: Upload, field: str, folder: str, *, cv: bool = False) -> Stored:
    name, data = upload
    if not data:
        raise ValidationFailed("Choose a file.", {field: "required"})
    if len(data) > rules.CV_MAX_BYTES:
        raise ValidationFailed("The file must be smaller than 5 MB.", {field: "too large"})
    detected = rules.detect_cv_type(data, name) if cv else rules.detect_document_type(data, name)
    if detected is None:
        message = "Choose a PDF or Word file." if cv else "Choose a PDF, Word, JPG or PNG file."
        raise ValidationFailed(message, {field: "wrong type"})
    mime, extension = detected
    return f"{folder}/{uuid4().hex}.{extension}", data, mime, rules.safe_file_name(name)


async def create_public(
    body: ApplicationCreate,
    cv_name: str,
    cv_data: bytes,
    ip_hash: str | None,
    education_files: list[Upload] | None = None,
    registration_file: Upload | None = None,
) -> ApplicationReceived:
    """Checks run cheapest first: honeypot, files, then the database."""
    if body.website.strip():
        raise ValidationFailed(GENERIC_FAILURE)
    uploads = education_files or []
    cv_file: Stored | None = None
    # A CV is optional once education is listed; a file that was chosen is still checked.
    if cv_name or cv_data or not body.education:
        if not cv_data:
            raise ValidationFailed("Choose a CV file.", {"cv": "required"})
        cv_file = _check_file((cv_name, cv_data), "cv", "cv", cv=True)

    indexes = [e.file_index for e in body.education if e.file_index is not None]
    if len(set(indexes)) != len(indexes) or sorted(indexes) != list(range(len(uploads))):
        raise ValidationFailed("Attach your documents again.", {"education": "files"})
    checked = [_check_file(u, "education", "application-docs") for u in uploads]
    licence = (
        _check_file(registration_file, "registration_file", "application-docs")
        if registration_file
        else None
    )
    files = [f for f in (cv_file, licence, *checked) if f]
    if sum(len(f[1]) for f in files) > history.MAX_TOTAL_BYTES:
        raise ValidationFailed(
            "Your files are too large together. Keep them under 20 MB.", {"education": "too large"}
        )

    job_id: PydanticObjectId | None = None
    title = ""
    registration_required = False
    if body.job_id:
        job = await jobs_repo.get_public(body.job_id)
        if job is None:
            raise ValidationFailed("That role is no longer open.", {"job_id": "not open"})
        job_id = job.id
        title = job.title.get("en") or next(iter(job.title.values()), "")
        if registration.section_visible(job.department, job.registration_section):
            registration_required = job.registration_required
        else:
            # This role has no registration section, so anything sent for it is dropped.
            licence = None
            body = body.model_copy(update={"registration_number": "", "registration_expiry": ""})
    if registration_required and not body.registration_number:
        raise ValidationFailed(
            "Enter your professional registration number.", {"registration_number": "required"}
        )
    for stored in files:
        if not await scan_cv(stored[1]):
            raise ValidationFailed(GENERIC_FAILURE, {"cv": "refused"})

    phone_e164 = normalise_e164(body.phone)
    if phone_e164 is None:  # unreachable: the schema already checked it
        raise ValidationFailed("Enter a valid Uganda phone number.", {"phone": "invalid"})
    now = datetime.now(UTC)
    doc = Application(
        job_id=job_id,
        job_title_snapshot=title or rules.GENERAL_INTEREST,
        name=body.name,
        phone_raw=body.phone,
        phone_e164=phone_e164,
        email=str(body.email),
        registration_number=body.registration_number,
        qualification=body.qualification
        or history.qualification_summary(body.education),
        experience_years=history.total_years(body.experience)
        if body.experience
        else body.experience_years,
        education=[
            EducationEntry(
                id=uuid4().hex,
                **e.model_dump(exclude={"file_index"}),
                file_key=checked[e.file_index][0] if e.file_index is not None else None,
                file_name=checked[e.file_index][3] if e.file_index is not None else "",
            )
            for e in body.education
        ],
        experience=[ExperienceEntry(**e.model_dump()) for e in body.experience],
        registration_expiry=body.registration_expiry,
        registration_file_key=licence[0] if licence else None,
        registration_file_name=licence[3] if licence else "",
        area=body.area,
        availability=body.availability,
        cv_file_key=cv_file[0] if cv_file else None,
        cv_file_name=cv_file[3] if cv_file else "",
        cover_note=body.cover_note,
        consent=True,
        consent_at=now,
        ip_hash=ip_hash,
        delete_after=rules.delete_after(now),
        events=[ApplicationEvent(kind="received", text="Application received from the website")],
    )
    stored_keys: list[str] = []
    try:
        for key, data, mime, _ in files:
            await get_storage().put(Bucket.PRIVATE, key, data, mime)
            stored_keys.append(key)
        await doc.insert()
    except Exception:
        for key in stored_keys:  # no files without a record
            await get_storage().delete(Bucket.PRIVATE, key)
        raise
    task = asyncio.create_task(_acknowledge(doc))  # the applicant does not wait for SMS retries
    _pending.add(task)
    task.add_done_callback(_pending.discard)
    return ApplicationReceived()


_pending: set[asyncio.Task[None]] = set()


async def _acknowledge(doc: Application) -> None:
    try:
        line = await messages.notify(doc, "received")
        await repo.push_event(doc.id, ApplicationEvent(kind="note", text=line))
    except Exception:
        log.exception("could not acknowledge an application")


async def preview_message(application_id: str, stage: Stage, location: str, when: str) -> MessagePreview:
    doc = await _get(application_id)
    return MessagePreview(
        subject=messages.SUBJECTS[stage],
        message=messages.default_message(doc, stage, location, when),
        sms=await messages.sms_text(doc, stage, location, when),
        sender=await messages.sender_address(),
    )


async def list_admin(
    page: PageParams, stage: Stage | None, job_id: str | None, q: str | None
) -> Page[ApplicationItem]:
    docs, total = await repo.list_admin(page, stage, job_id, q)
    return Page(
        items=[to_item(d) for d in docs], total=total, page=page.page, page_size=page.page_size
    )


async def _get(application_id: str) -> Application:
    doc = await repo.get(application_id)
    if doc is None:
        raise NotFound("Application not found.")
    return doc


async def get_admin(application_id: str) -> ApplicationDetail:
    return await to_detail(await _get(application_id))


async def update(
    principal: Principal, application_id: str, body: ApplicationUpdate, ip_hash: str | None
) -> ApplicationDetail:
    doc = await _get(application_id)
    changes = body.model_dump(exclude_unset=True)
    if "stage" in changes and changes["stage"] is None:
        raise ValidationFailed("Choose a stage.", {"stage": "required"})
    before = _snapshot(doc)
    stage = changes.get("stage", doc.stage)
    reason = changes["decline_reason"] if "decline_reason" in changes else doc.decline_reason
    if stage == "declined":
        if not (reason or "").strip():
            raise ValidationFailed(
                "Please give a reason for declining.", {"decline_reason": "required"}
            )
    else:
        reason = None  # a reason only belongs to a declined application
    events: list[ApplicationEvent] = []
    moved = stage != doc.stage
    uid = _uid(principal)
    if stage != doc.stage:
        events.append(
            ApplicationEvent(
                user_id=uid,
                kind="stage_change",
                data={"from": doc.stage, "to": stage},
                text=f"Stage changed from {doc.stage} to {stage}",
            )
        )
    if "rating" in changes and changes["rating"] != doc.rating:
        events.append(
            ApplicationEvent(
                user_id=uid,
                kind="rating",
                data={"from": doc.rating, "to": changes["rating"]},
                text="Rating changed",
            )
        )
    doc.stage = stage
    doc.decline_reason = reason
    if "rating" in changes:
        doc.rating = changes["rating"]
    doc.events.extend(events)
    # Successful candidates are kept; everyone else follows the 12-month rule.
    doc.delete_after = None if stage in ("offer", "hired") else (doc.delete_after or rules.delete_after(datetime.now(UTC)))
    await doc.save()
    follow_up: list[str] = []
    if moved and body.notify:
        follow_up.append(
            await messages.notify(
                doc, stage, message=body.message,
                location=body.interview_location, when=body.interview_when,
            )  # fmt: skip
        )
    if moved and stage == "hired" and body.create_account:
        follow_up.append(await accounts.create_nurse_account(principal, doc, ip_hash))
    for line in follow_up:
        await repo.push_event(doc.id, ApplicationEvent(user_id=uid, kind="note", text=line))
    if follow_up:
        doc = await _get(application_id)
    await audit.record(
        principal,
        "application.update",
        ITEM_TYPE,
        str(doc.id),
        doc.name,
        before=before,
        after=_snapshot(doc),
        ip_hash=ip_hash,
    )
    return await to_detail(doc)


async def add_note(
    principal: Principal, application_id: str, text: str, ip_hash: str | None
) -> ApplicationDetail:
    doc = await _get(application_id)
    await repo.push_event(doc.id, ApplicationEvent(user_id=_uid(principal), kind="note", text=text))
    # The note text stays out of the audit log: it can hold personal opinions about a person.
    await audit.record(
        principal, "application.note", ITEM_TYPE, str(doc.id), doc.name, ip_hash=ip_hash
    )
    return await to_detail(await _get(application_id))


async def cv_link(principal: Principal, application_id: str, ip_hash: str | None) -> CvLink:
    doc = await _get(application_id)
    if not doc.cv_file_key:
        raise NotFound("No CV on file.")
    url = await get_storage().signed_url(Bucket.PRIVATE, doc.cv_file_key, rules.CV_LINK_SECONDS)
    await repo.push_event(
        doc.id, ApplicationEvent(user_id=_uid(principal), kind="cv_viewed", text="CV opened")
    )
    await audit.record(
        principal, "application.cv_view", ITEM_TYPE, str(doc.id), doc.name, ip_hash=ip_hash
    )
    return CvLink(url=url, expires_at=datetime.now(UTC) + timedelta(seconds=rules.CV_LINK_SECONDS))


async def document_link(
    principal: Principal, application_id: str, document_id: str, ip_hash: str | None
) -> CvLink:
    """A short-lived link to one certificate, or to the licence card ("registration")."""
    doc = await _get(application_id)
    if document_id == "registration":
        key, label = doc.registration_file_key, "Licence card"
    else:
        entry = next((e for e in doc.education if e.id == document_id), None)
        key = entry.file_key if entry else None
        label = "Certificate"
    if not key:
        raise NotFound("No file on record.")
    url = await get_storage().signed_url(Bucket.PRIVATE, key, rules.CV_LINK_SECONDS)
    await repo.push_event(
        doc.id, ApplicationEvent(user_id=_uid(principal), kind="cv_viewed", text=f"{label} opened")
    )
    await audit.record(
        principal, "application.document_view", ITEM_TYPE, str(doc.id), doc.name, ip_hash=ip_hash
    )
    return CvLink(url=url, expires_at=datetime.now(UTC) + timedelta(seconds=rules.CV_LINK_SECONDS))


def file_keys(doc: Application) -> list[str]:
    keys = [doc.cv_file_key, doc.registration_file_key, *(e.file_key for e in doc.education)]
    return [key for key in keys if key]


async def purge_expired(now: datetime) -> int:
    """Delete expired applications and their files (12 months, spec 6.3).

    Files go first. If one cannot be removed, the record stays so tomorrow's run can retry.
    """
    removed = 0
    for doc in await repo.expired(now):
        try:
            for key in file_keys(doc):
                await get_storage().delete(Bucket.PRIVATE, key)
            await doc.delete()
        except Exception:
            log.exception("could not delete expired application %s", doc.id)
            continue
        removed += 1
    return removed
