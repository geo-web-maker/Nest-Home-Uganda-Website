"""Business rules for feedback forms. Audit calls live here, not in the router."""

import asyncio
import secrets
from datetime import UTC, datetime

from beanie import PydanticObjectId

from app.core.config import get_settings
from app.core.deps import Principal
from app.core.errors import NotFound, ValidationFailed
from app.core.pagination import Page, PageParams
from app.modules.audit import service as audit
from app.modules.care_clients.models import CareClient
from app.modules.feedback import render
from app.modules.feedback import repository as repo
from app.modules.feedback import rules
from app.modules.feedback.models import FeedbackForm, FeedbackInvite, FeedbackResponse, Question
from app.modules.feedback.schemas import (
    AnswerOut,
    FormDetail,
    FormIn,
    FormListItem,
    FormPublic,
    FormSummary,
    FormUpdate,
    InviteCreate,
    InviteOut,
    QuestionIn,
    QuestionOut,
    QuestionSummary,
    ResponseCreate,
    ResponseCreated,
    ResponseOut,
)

ITEM_TYPE = "feedback_form"
UNAVAILABLE = "This feedback form is not available."
BAD_LINK = "This personal link is not valid or has already been used."


def _questions(items: list[QuestionIn]) -> list[Question]:
    taken = {q.id for q in items if q.id}
    out: list[Question] = []
    for q in items:
        qid = q.id or rules.new_question_id(taken)
        taken.add(qid)
        out.append(
            Question(id=qid, type=q.type, text=q.text, required=q.required, options=q.options)
        )
    return out


def _qout(q: Question) -> QuestionOut:
    return QuestionOut(id=q.id, type=q.type, text=q.text, required=q.required, options=q.options)


def to_list_item(doc: FeedbackForm, responses: int) -> FormListItem:
    return FormListItem(
        id=str(doc.id),
        title=doc.title,
        slug=doc.slug,
        status=doc.status,
        anonymous=doc.anonymous,
        question_count=len(doc.questions),
        response_count=responses,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def public_link(slug: str, token: str | None = None) -> str:
    """Absolute link to a form on the public site, built from the configured frontend URL.

    Returns "" when no URL is configured, so a relative path is never handed out as a link.
    """
    base = get_settings().frontend_url.strip().rstrip("/")
    if not base:
        return ""
    path = f"{base}/feedback/{slug}"
    return f"{path}?t={token}" if token else path


def to_detail(doc: FeedbackForm, responses: int) -> FormDetail:
    return FormDetail(
        **to_list_item(doc, responses).model_dump(),
        description=doc.description,
        thank_you=doc.thank_you,
        questions=[_qout(q) for q in doc.questions],
        public_url=public_link(doc.slug),
    )


async def _get(form_id: str) -> FeedbackForm:
    doc = await repo.get_form(form_id)
    if doc is None:
        raise NotFound("Feedback form not found.")
    return doc


async def _unique_slug(title: str) -> str:
    slug = rules.slugify(title)
    while await repo.slug_taken(slug):
        slug = rules.with_suffix(rules.slugify(title))
    return slug


def _need_questions_to_open(status: str, questions: list[Question]) -> None:
    if status == "open" and not questions:
        raise ValidationFailed(
            "Add at least one question before you open the form.", {"questions": "Add a question."}
        )


async def list_admin(page: PageParams, q: str | None) -> Page[FormListItem]:
    docs, total = await repo.list_forms(page, q)
    counts = await repo.response_counts([d.id for d in docs])
    return Page(
        items=[to_list_item(d, counts.get(d.id, 0)) for d in docs],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


async def create(principal: Principal, body: FormIn, ip_hash: str | None) -> FormDetail:
    questions = _questions(body.questions)
    _need_questions_to_open(body.status, questions)
    doc = FeedbackForm(
        title=body.title,
        slug=await _unique_slug(body.title),
        description=body.description,
        thank_you=body.thank_you,
        status=body.status,
        anonymous=body.anonymous,
        questions=questions,
    )
    await doc.insert()
    await audit.record(
        principal, "feedback.create", ITEM_TYPE, str(doc.id), doc.title, ip_hash=ip_hash
    )
    return to_detail(doc, 0)


async def get_admin(form_id: str) -> FormDetail:
    doc = await _get(form_id)
    return to_detail(doc, await repo.count_responses(doc.id))


async def update(
    principal: Principal, form_id: str, body: FormUpdate, ip_hash: str | None
) -> FormDetail:
    doc = await _get(form_id)
    before = {
        "status": doc.status,
        "anonymous": doc.anonymous,
        "title": doc.title,
        "questions": len(doc.questions),
    }
    fields = body.model_dump(exclude_unset=True, exclude={"questions"})
    for key, value in fields.items():
        if value is not None:
            setattr(doc, key, value)
    if body.questions is not None:
        doc.questions = _questions(body.questions)
    _need_questions_to_open(doc.status, doc.questions)
    await doc.save()
    await audit.record(
        principal,
        "feedback.update",
        ITEM_TYPE,
        str(doc.id),
        doc.title,
        before=before,
        after={
            "status": doc.status,
            "anonymous": doc.anonymous,
            "title": doc.title,
            "questions": len(doc.questions),
        },
        ip_hash=ip_hash,
    )
    return to_detail(doc, await repo.count_responses(doc.id))


async def delete(principal: Principal, form_id: str, ip_hash: str | None) -> None:
    doc = await _get(form_id)
    await repo.delete_responses(doc.id)
    await doc.delete()
    await audit.record(
        principal, "feedback.delete", ITEM_TYPE, str(doc.id), doc.title, ip_hash=ip_hash
    )


async def summary(form_id: str) -> FormSummary:
    doc = await _get(form_id)
    responses = await repo.all_responses(doc.id)
    rows = rules.summarise(doc.questions, responses)
    return FormSummary(
        form_id=str(doc.id),
        total=len(responses),
        last_response_at=responses[-1].created_at if responses else None,
        questions=[QuestionSummary(**r) for r in rows],
        nps=rules.net_promoter(doc.questions, rows),
    )


async def list_responses(form_id: str, page: PageParams) -> Page[ResponseOut]:
    doc = await _get(form_id)
    items, total = await repo.list_responses(doc.id, page)
    return Page(
        items=[
            ResponseOut(
                id=str(r.id),
                created_at=r.created_at,
                client_id=r.client_id,
                client_name=r.client_name,
                answers=[AnswerOut(question_id=a.question_id, value=a.value) for a in r.answers],
            )
            for r in items
        ],
        total=total,
        page=page.page,
        page_size=page.page_size,
    )


async def export_csv(principal: Principal, form_id: str, ip_hash: str | None) -> tuple[str, str]:
    doc = await _get(form_id)
    responses = await repo.all_responses(doc.id)
    await audit.record(
        principal, "feedback.export", ITEM_TYPE, str(doc.id), doc.title, ip_hash=ip_hash
    )
    return doc.slug, rules.to_csv(doc.questions, responses, named=not doc.anonymous)


async def sample_pdf(form_id: str) -> tuple[str, bytes]:
    """A blank printable copy of the form. Works for drafts; it reads no responses, so nothing is audited."""
    doc = await _get(form_id)
    return doc.slug, await asyncio.to_thread(render.sample_pdf, doc)


def _invite_out(doc: FeedbackInvite, slug: str) -> InviteOut:
    return InviteOut(
        id=str(doc.id),
        client_id=doc.client_id,
        client_name=doc.client_name,
        token=doc.token,
        link=public_link(slug, doc.token),
        created_at=doc.created_at,
        used_at=doc.used_at,
    )


async def list_invites(form_id: str) -> list[InviteOut]:
    doc = await _get(form_id)
    return [_invite_out(i, doc.slug) for i in await repo.list_invites(doc.id)]


async def create_invite(
    principal: Principal, form_id: str, body: InviteCreate, ip_hash: str | None
) -> InviteOut:
    doc = await _get(form_id)
    client = await CareClient.find_one(CareClient.id == body.client_id)
    if client is None:
        raise ValidationFailed("Choose a client.", {"client_id": "Client not found."})
    existing = await repo.find_open_invite(doc.id, client.id)
    if existing:  # one waiting link per client and form, so a resend never creates a second one
        return _invite_out(existing, doc.slug)
    invite = FeedbackInvite(
        form_id=doc.id,
        client_id=client.id,
        client_name=client.display_name,
        token=secrets.token_urlsafe(16),
        created_by=principal.user_id,
    )
    await invite.insert()
    await audit.record(
        principal,
        "feedback.invite",
        ITEM_TYPE,
        str(doc.id),
        doc.title,
        after={"client_id": client.id},
        ip_hash=ip_hash,
    )
    return _invite_out(invite, doc.slug)


async def delete_invite(
    principal: Principal, form_id: str, invite_id: str, ip_hash: str | None
) -> None:
    doc = await _get(form_id)
    invite = await repo.get_invite(doc.id, invite_id)
    if invite is None:
        raise NotFound("Link not found.")
    if invite.used_at is not None:
        raise ValidationFailed("This link has already been answered, so it is kept for the record.")
    await invite.delete()
    await audit.record(
        principal,
        "feedback.invite_revoke",
        ITEM_TYPE,
        str(doc.id),
        doc.title,
        after={"client_id": invite.client_id},
        ip_hash=ip_hash,
    )


async def _open_form(slug: str) -> FeedbackForm:
    doc = await repo.get_form_by_slug(slug)
    if doc is None or doc.status != "open":
        raise NotFound(UNAVAILABLE)
    return doc


async def _usable_invite(doc: FeedbackForm, token: str | None) -> FeedbackInvite | None:
    """The waiting invite for this token. A named form cannot be answered without one."""
    if not token:
        if not doc.anonymous:
            raise NotFound(UNAVAILABLE)
        return None
    invite = await repo.get_invite_by_token(doc.id, token)
    if invite is None or invite.used_at is not None:
        raise NotFound(BAD_LINK)
    return invite


async def public_get(slug: str, token: str | None = None) -> FormPublic:
    doc = await _open_form(slug)
    invite = await _usable_invite(doc, token)
    return FormPublic(
        slug=doc.slug,
        anonymous=doc.anonymous,
        personal=invite is not None,
        title=doc.title,
        description=doc.description,
        thank_you=doc.thank_you,
        questions=[_qout(q) for q in doc.questions],
    )


async def public_submit(
    slug: str, body: ResponseCreate, lang: str, ip_hash: str | None
) -> ResponseCreated:
    if body.website:  # honeypot
        raise ValidationFailed("We couldn't send that. Please try again later.")
    doc = await _open_form(slug)
    invite = await _usable_invite(doc, body.token)
    given = {a.question_id: a.value for a in body.answers}
    if len(given) != len(body.answers):
        raise ValidationFailed("We couldn't send that. Please reload the page and try again.")
    answers = rules.check_answers(doc.questions, given)
    if invite is not None and not await repo.claim_invite(invite.id, datetime.now(UTC)):
        raise NotFound(BAD_LINK)
    named = invite is not None and not doc.anonymous
    await FeedbackResponse(
        form_id=PydanticObjectId(doc.id),
        answers=answers,
        language=lang,
        ip_hash=None if invite is not None else ip_hash,
        client_id=invite.client_id if named and invite else None,
        client_name=invite.client_name if named and invite else None,
    ).insert()
    return ResponseCreated(thank_you=doc.thank_you)
