from datetime import UTC, datetime

from app.core import sandbox
from app.core.deps import Principal
from app.core.errors import AppError, Forbidden
from app.modules.audit import service as audit
from app.modules.guide_checks import catalogue, rules
from app.modules.guide_checks.models import GuideCheck


def _id(target: str, app: str, key: str) -> str:
    return f"{target}|{app}|{key}"


async def can_test(principal: Principal) -> bool:
    """The super administrator, or one of the test accounts (the way into the nurse app)."""
    return principal.is_superadmin or await sandbox.is_test_user(principal.user_id)


async def status(principal: Principal) -> dict:
    rows = await GuideCheck.find_all().to_list()
    return {"released": rules.released(rows), "can_test": await can_test(principal)}


async def record_run(
    principal: Principal,
    *,
    target: str,
    app: str,
    key: str,
    version: int,
    skipped: int,
    missing: int,
) -> None:
    if not await can_test(principal):
        raise Forbidden("Only the super administrator or a test account can record a tour test.")
    expected = rules.current_version(target, app, key)
    if expected is None:
        raise AppError("guide_section_unknown", "That tour section does not exist.", 422)
    if version != expected:
        raise AppError(
            "guide_version_old", "This app is out of date. Update it, then run the tour again.", 409
        )
    row = await GuideCheck.get(_id(target, app, key))
    now = datetime.now(UTC)
    if row is None:
        row = GuideCheck(
            id=_id(target, app, key),
            target=target,
            app=app,
            key=key,
            version=version,
            ran_at=now,
            ran_by=principal.user_id,
        )
    elif row.version != version:
        row.passed_at = row.passed_by = None  # the tour changed, so the old tick no longer counts
    row.version, row.ran_at, row.ran_by = version, now, principal.user_id
    row.skipped, row.missing = skipped, missing
    await row.save()


async def checklist() -> dict:
    stored = await GuideCheck.find_all().to_list()
    by_id = {row.id: row for row in stored}
    items = []
    for target, app, key, version in catalogue.required():
        row = by_id.get(_id(target, app, key))
        current = row if row and row.version == version else None
        items.append(
            {
                "target": target,
                "app": app,
                "key": key,
                "ran_at": current.ran_at if current else None,
                "skipped": current.skipped if current else 0,
                "missing": current.missing if current else 0,
                "passed_at": current.passed_at if current else None,
            }
        )
    return {"released": rules.released(stored), "items": items}


async def set_passed(
    principal: Principal, *, target: str, app: str, key: str, passed: bool
) -> dict:
    version = rules.current_version(target, app, key)
    row = await GuideCheck.get(_id(target, app, key))
    if row is None or row.version != version:
        raise AppError(
            "guide_section_not_run",
            "Go through this section on that device before ticking it.",
            409,
        )
    row.passed_at = datetime.now(UTC) if passed else None
    row.passed_by = principal.user_id if passed else None
    await row.save()
    await audit.record(
        principal,
        "guide.section_passed" if passed else "guide.section_unticked",
        "guide_check",
        row.id,
        row.id,
    )
    return await checklist()
