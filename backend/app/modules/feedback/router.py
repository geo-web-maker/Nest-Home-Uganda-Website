"""Routers contain no business logic. Scope map: reads need feedback:read, writes feedback:write.

The public POST is rate limited per IP before anything else runs.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.deps import Principal, require_scopes
from app.core.i18n import language
from app.core.pagination import Page, PageParams, page_params
from app.core.rate_limit import client_ip, rate_limit
from app.core.turnstile import require_turnstile
from app.core.security import hash_ip
from app.modules.feedback import service
from app.modules.feedback.schemas import (
    FormDetail,
    FormIn,
    FormListItem,
    FormPublic,
    FormSummary,
    FormUpdate,
    InviteCreate,
    InviteOut,
    ResponseCreate,
    ResponseCreated,
    ResponseOut,
    StandardQuestion,
)
from app.modules.feedback.templates import STANDARD_QUESTIONS

public_router = APIRouter(prefix="/public/feedback", tags=["public-feedback"])
admin_router = APIRouter(prefix="/admin/feedback", tags=["admin-feedback"])

CanRead = Annotated[Principal, Depends(require_scopes("feedback:read"))]
CanWrite = Annotated[Principal, Depends(require_scopes("feedback:write"))]


@public_router.get("/{slug}", response_model=FormPublic)
async def public_get(
    slug: str, response: Response, t: Annotated[str | None, Query(max_length=64)] = None
) -> FormPublic:
    response.headers["Cache-Control"] = "no-store"
    return await service.public_get(slug, t)


@public_router.post(
    "/{slug}/responses",
    response_model=ResponseCreated,
    status_code=201,
    dependencies=[Depends(rate_limit("feedback", 20, 3600)), Depends(require_turnstile)],
)
async def public_submit(
    slug: str,
    body: ResponseCreate,
    request: Request,
    lang: Annotated[str, Depends(language)],
) -> ResponseCreated:
    return await service.public_submit(slug, body, lang, hash_ip(client_ip(request)))


@admin_router.get("", response_model=Page[FormListItem])
async def admin_list(
    _: CanRead,
    page: Annotated[PageParams, Depends(page_params)],
    q: Annotated[str | None, Query(max_length=80)] = None,
) -> Page[FormListItem]:
    return await service.list_admin(page, q)


@admin_router.get("/standard-questions", response_model=list[StandardQuestion])
async def admin_standard_questions(_: CanRead) -> list[StandardQuestion]:
    return [StandardQuestion(**q) for q in STANDARD_QUESTIONS]


@admin_router.post("", response_model=FormDetail, status_code=201)
async def admin_create(body: FormIn, principal: CanWrite, request: Request) -> FormDetail:
    return await service.create(principal, body, hash_ip(client_ip(request)))


@admin_router.get("/{form_id}", response_model=FormDetail)
async def admin_get(form_id: str, _: CanRead) -> FormDetail:
    return await service.get_admin(form_id)


@admin_router.patch("/{form_id}", response_model=FormDetail)
async def admin_update(
    form_id: str, body: FormUpdate, principal: CanWrite, request: Request
) -> FormDetail:
    return await service.update(principal, form_id, body, hash_ip(client_ip(request)))


@admin_router.delete("/{form_id}", status_code=204)
async def admin_delete(form_id: str, principal: CanWrite, request: Request) -> Response:
    await service.delete(principal, form_id, hash_ip(client_ip(request)))
    return Response(status_code=204)


@admin_router.get("/{form_id}/summary", response_model=FormSummary)
async def admin_summary(form_id: str, _: CanRead) -> FormSummary:
    return await service.summary(form_id)


@admin_router.get("/{form_id}/responses", response_model=Page[ResponseOut])
async def admin_responses(
    form_id: str, _: CanRead, page: Annotated[PageParams, Depends(page_params)]
) -> Page[ResponseOut]:
    return await service.list_responses(form_id, page)


@admin_router.get("/{form_id}/export.csv")
async def admin_export(form_id: str, principal: CanRead, request: Request) -> Response:
    slug, body = await service.export_csv(principal, form_id, hash_ip(client_ip(request)))
    return Response(
        content="﻿" + body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="feedback-{slug}.csv"'},
    )


@admin_router.get("/{form_id}/sample.pdf")
async def admin_sample_pdf(form_id: str, _: CanRead) -> Response:
    slug, body = await service.sample_pdf(form_id)
    return Response(
        content=body,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="feedback-{slug}-sample.pdf"'},
    )


@admin_router.get("/{form_id}/invites", response_model=list[InviteOut])
async def admin_invites(form_id: str, _: CanRead) -> list[InviteOut]:
    return await service.list_invites(form_id)


@admin_router.post("/{form_id}/invites", response_model=InviteOut, status_code=201)
async def admin_create_invite(
    form_id: str, body: InviteCreate, principal: CanWrite, request: Request
) -> InviteOut:
    return await service.create_invite(principal, form_id, body, hash_ip(client_ip(request)))


@admin_router.delete("/{form_id}/invites/{invite_id}", status_code=204)
async def admin_delete_invite(
    form_id: str, invite_id: str, principal: CanWrite, request: Request
) -> Response:
    await service.delete_invite(principal, form_id, invite_id, hash_ip(client_ip(request)))
    return Response(status_code=204)
