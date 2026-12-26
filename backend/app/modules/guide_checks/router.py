from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.deps import Principal, get_principal
from app.core.errors import Forbidden
from app.core.rate_limit import rate_limit
from app.core.totp_guard import require_totp_session
from app.modules.guide_checks import service, test_link

# Any signed-in user may ask whether tours are unlocked; only testers may record a run.
router = APIRouter(prefix="/auth", tags=["guide"])
admin_router = APIRouter(prefix="/admin/guide-checks", tags=["guide"])


def _superadmin(principal: Principal = Depends(require_totp_session)) -> Principal:
    if not principal.is_superadmin:
        raise Forbidden("Super administrator access required.")
    return principal


class SectionRef(BaseModel):
    target: Literal["desktopBrowser", "phoneBrowser", "androidNurse", "androidAdmin"]
    app: Literal["admin", "nurse"]
    key: str = Field(min_length=1, max_length=128)


class RunBody(SectionRef):
    version: int = Field(ge=1)
    skipped: int = Field(default=0, ge=0, le=100)
    missing: int = Field(default=0, ge=0, le=100)


class ProgressBody(BaseModel):
    app: Literal["admin", "nurse"]
    key: str = Field(min_length=1, max_length=128)
    version: int = Field(ge=1)


class PassBody(SectionRef):
    passed: bool


class OpenBody(BaseModel):
    app: Literal["admin", "nurse"]
    key: str = Field(min_length=1, max_length=128)
    open: bool


class LinkBody(BaseModel):
    app: Literal["admin", "nurse"]
    code: str = Field(min_length=6, max_length=64)


class TokenBody(BaseModel):
    token: str = Field(max_length=200)


@admin_router.post("/test-link", dependencies=[Depends(rate_limit("guide_test_link", 5, 300))])
async def create_test_link(body: LinkBody, principal: Principal = Depends(_superadmin)):
    return await test_link.create(principal, body.app, body.code)


# Public on purpose: the signed, one-hour token is the whole permission, and it opens only practice.
@router.post(
    "/guide-test-link",
    dependencies=[Depends(rate_limit("guide_test_link_check", 30, 300))],
)
async def check_test_link(body: TokenBody):
    return test_link.check(body.token)


@router.get("/guide-status")
async def guide_status(principal: Principal = Depends(get_principal)):
    return await service.status(principal)


@router.post("/guide-runs", status_code=204)
async def record_run(body: RunBody, principal: Principal = Depends(get_principal)) -> None:
    await service.record_run(principal, **body.model_dump())


# Any signed-in user records their own progress. It is never shown to anyone else.
@router.post("/guide-progress", status_code=204)
async def record_progress(
    body: ProgressBody, principal: Principal = Depends(get_principal)
) -> None:
    await service.record_progress(principal, **body.model_dump())


@admin_router.get("")
async def checklist(_: Principal = Depends(_superadmin)):
    return await service.checklist()


@admin_router.put("")
async def set_passed(body: PassBody, principal: Principal = Depends(_superadmin)):
    return await service.set_passed(principal, **body.model_dump())


@admin_router.put("/open")
async def set_open(body: OpenBody, principal: Principal = Depends(_superadmin)):
    return await service.set_open(principal, app=body.app, key=body.key, is_open=body.open)
