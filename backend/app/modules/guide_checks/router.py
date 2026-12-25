from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.deps import Principal, get_principal
from app.core.errors import Forbidden
from app.core.totp_guard import require_totp_session
from app.modules.guide_checks import service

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


class PassBody(SectionRef):
    passed: bool


@router.get("/guide-status")
async def guide_status(principal: Principal = Depends(get_principal)):
    return await service.status(principal)


@router.post("/guide-runs", status_code=204)
async def record_run(body: RunBody, principal: Principal = Depends(get_principal)) -> None:
    await service.record_run(principal, **body.model_dump())


@admin_router.get("")
async def checklist(_: Principal = Depends(_superadmin)):
    return await service.checklist()


@admin_router.put("")
async def set_passed(body: PassBody, principal: Principal = Depends(_superadmin)):
    return await service.set_passed(principal, **body.model_dump())
