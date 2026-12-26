from datetime import UTC, datetime

from app.core import sandbox
from app.core.deps import Principal
from app.core.errors import AppError, Forbidden
from app.modules.audit import service as audit
from app.modules.guide_checks import catalogue, rules
from app.modules.guide_checks.models import GuideCheck, GuideClosure, GuideProgress


def _id(target: str, app: str, key: str) -> str:
    return f"{target}|{app}|{key}"


async def can_test(principal: Principal) -> bool:
    """The super administrator, or one of the test accounts (the way into the nurse app)."""
    return principal.is_superadmin or await sandbox.is_test_user(principal.user_id)


async def closed_sections() -> list[str]:
    return sorted(row.id for row in await GuideClosure.find_all().to_list())


async def progress(principal: Principal) -> dict:
    """This person's own sections: finished, and finished before the tour last changed."""
    rows = await GuideProgress.find({"user_id": principal.user_id}).to_list()
    done, updated = [], []
    for row in rows:
        current = catalogue.sections(row.app).get(row.key)
        if current is not None:
            (done if row.version == current else updated).append(f"{row.app}|{row.key}")
    return {"done": sorted(done), "updated": sorted(updated)}


async def record_progress(principal: Principal, *, app: str, key: str, version: int) -> None:
    expected = catalogue.sections(app).get(key)
    if expected is None:
        raise AppError("guide_section_unknown", "That tour section does not exist.", 422)
    if version != expected:
        raise AppError(
            "guide_version_old", "This app is out of date. Update it, then run the tour again.", 409
        )
    await GuideProgress(
        id=f"{principal.user_id}|{app}|{key}",
        user_id=principal.user_id,
        app=app,
        key=key,
        version=version,
        done_at=datetime.now(UTC),
    ).save()


async def status(principal: Principal) -> dict:
    """Tours are open to everyone, apart from the sections listed in "closed"."""
    rows = await GuideCheck.find_all().to_list()
    closed = await closed_sections()
    return {
        "open": True,
        "closed": closed,
        # Older apps only read "released" and cannot close one section, so they stay
        # locked unless everything is signed off and nothing is closed.
        "released": rules.released(rows) and not closed,
        "can_test": await can_test(principal),
        **await progress(principal),
    }


async def set_open(principal: Principal, *, app: str, key: str, is_open: bool) -> dict:
    if not rules.known_section(app, key):
        raise AppError("guide_section_unknown", "That tour section does not exist.", 422)
    section = f"{app}|{key}"
    row = await GuideClosure.get(section)
    if is_open == (row is None):
        return await checklist()
    if row is None:
        row = GuideClosure(id=section, closed_at=datetime.now(UTC), closed_by=principal.user_id)
        await row.save()
    else:
        await row.delete()
    await audit.record(
        principal,
        "guide.section_opened" if is_open else "guide.section_closed",
        "guide_closure",
        section,
        section,
    )
    return await checklist()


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
    return {
        "released": rules.released(stored),
        "closed": await closed_sections(),
        "items": items,
    }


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
