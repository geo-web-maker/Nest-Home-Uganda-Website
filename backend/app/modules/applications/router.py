"""Routers contain no business logic. Reads need applications:read, writes applications:write.

The public POST is rate limited (3 per IP per day, spec 6.4) before anything else runs and
reads the CV one byte past the limit so an oversized upload is refused without loading it all.
"""

import json
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError

from app.core.deps import Principal, require_scopes
from app.core.errors import ValidationFailed
from app.core.pagination import Page, PageParams, page_params
from app.core.rate_limit import client_ip, rate_limit
from app.core.turnstile import require_turnstile
from app.core.security import hash_ip
from app.modules.applications import history, rules, service
from app.modules.applications.models import Stage
from app.modules.applications.schemas import (
    ApplicationCreate,
    ApplicationDetail,
    ApplicationItem,
    ApplicationReceived,
    ApplicationUpdate,
    CvLink,
    MessagePreview,
    NoteIn,
)

public_router = APIRouter(prefix="/public/applications", tags=["public-applications"])
admin_router = APIRouter(prefix="/admin/applications", tags=["admin-applications"])

CanRead = Annotated[Principal, Depends(require_scopes("applications:read"))]
CanWrite = Annotated[Principal, Depends(require_scopes("applications:write"))]
Text = Annotated[str, Form()]


def _entries(raw: str, field: str) -> list:
    """Lists arrive as JSON text inside the multipart form."""
    try:
        value = json.loads(raw) if raw.strip() else []
    except json.JSONDecodeError:
        value = None
    if not isinstance(value, list):
        raise ValidationFailed("Check your details and try again.", {field: "invalid"})
    return value


@public_router.post(
    "",
    response_model=ApplicationReceived,
    status_code=201,
    dependencies=[Depends(rate_limit("application", 3, 86400)), Depends(require_turnstile)],
)
async def public_create(
    request: Request,
    name: Text,
    phone: Text,
    email: Text,
    qualification: Text,
    experience_years: Text,
    area: Text,
    availability: Text,
    consent: Text,
    job_id: Text = "",
    registration_number: Text = "",
    cover_note: Text = "",
    website: Text = "",
    education: Text = "",
    experience: Text = "",
    registration_expiry: Text = "",
    cv: Annotated[UploadFile | None, File()] = None,
    education_files: Annotated[list[UploadFile] | None, File()] = None,
    registration_file: Annotated[UploadFile | None, File()] = None,
) -> ApplicationReceived:
    try:
        body = ApplicationCreate.model_validate(
            {
                "job_id": job_id,
                "name": name,
                "phone": phone,
                "email": email,
                "registration_number": registration_number,
                "qualification": qualification,
                "experience_years": experience_years,
                "area": area,
                "availability": availability,
                "cover_note": cover_note,
                "consent": consent.strip().lower() in {"true", "1", "on", "yes"},
                "website": website,
                "education": _entries(education, "education"),
                "experience": _entries(experience, "experience"),
                "registration_expiry": registration_expiry,
            }
        )
    except ValidationError as exc:
        raise RequestValidationError(exc.errors(include_context=False)) from exc
    uploads = education_files or []
    if len(uploads) > history.MAX_ENTRIES:
        raise ValidationFailed("Too many files.", {"education": "files"})
    limit = rules.CV_MAX_BYTES + 1
    return await service.create_public(
        body,
        (cv.filename or "") if cv else "",
        await cv.read(limit) if cv else b"",
        hash_ip(client_ip(request)),
        [(f.filename or "", await f.read(limit)) for f in uploads],
        (registration_file.filename or "", await registration_file.read(limit))
        if registration_file
        else None,
    )


@admin_router.get("", response_model=Page[ApplicationItem])
async def admin_list(
    _: CanRead,
    page: Annotated[PageParams, Depends(page_params)],
    stage: Stage | None = None,
    job: Annotated[str | None, Query(max_length=24)] = None,
    q: Annotated[str | None, Query(max_length=80)] = None,
) -> Page[ApplicationItem]:
    return await service.list_admin(page, stage, job, q)


@admin_router.get("/{application_id}", response_model=ApplicationDetail)
async def admin_get(application_id: str, _: CanRead) -> ApplicationDetail:
    return await service.get_admin(application_id)


@admin_router.get("/{application_id}/message", response_model=MessagePreview)
async def admin_message(
    application_id: str, stage: Stage, _: CanRead, location: str = "", when: str = ""
) -> MessagePreview:
    return await service.preview_message(application_id, stage, location, when)


@admin_router.patch("/{application_id}", response_model=ApplicationDetail)
async def admin_update(
    application_id: str, body: ApplicationUpdate, principal: CanWrite, request: Request
) -> ApplicationDetail:
    return await service.update(principal, application_id, body, hash_ip(client_ip(request)))


@admin_router.post("/{application_id}/notes", response_model=ApplicationDetail, status_code=201)
async def admin_add_note(
    application_id: str, body: NoteIn, principal: CanWrite, request: Request
) -> ApplicationDetail:
    return await service.add_note(principal, application_id, body.text, hash_ip(client_ip(request)))


@admin_router.get("/{application_id}/cv", response_model=CvLink)
async def admin_cv(application_id: str, principal: CanRead, request: Request) -> CvLink:
    return await service.cv_link(principal, application_id, hash_ip(client_ip(request)))


@admin_router.get("/{application_id}/documents/{document_id}", response_model=CvLink)
async def admin_document(
    application_id: str, document_id: str, principal: CanRead, request: Request
) -> CvLink:
    return await service.document_link(
        principal, application_id, document_id, hash_ip(client_ip(request))
    )
