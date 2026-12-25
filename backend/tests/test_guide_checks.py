import re
from pathlib import Path
from types import SimpleNamespace

from app.modules.guide_checks import catalogue, rules

ROOT = Path(__file__).resolve().parents[2]


def _rows(passed: bool = True) -> list[SimpleNamespace]:
    return [
        SimpleNamespace(target=t, app=a, key=k, version=v, passed_at=passed or None)
        for t, a, k, v in catalogue.required()
    ]


def test_catalogue_matches_the_tours() -> None:
    nav = (ROOT / "admin/src/features/admin/nav.ts").read_text()
    admin = (ROOT / "admin/src/guide/tours.ts").read_text()
    nurse = (ROOT / "nurse/src/guide/tours.ts").read_text()
    paths = [p for p in re.findall(r"\{ path: '([^']+)', labelKey", nav) if p != "/guide"]
    assert list(catalogue.ADMIN_SECTIONS) == paths
    assert f"version: {catalogue.ADMIN_TOUR_VERSION},\n    path: item.path" in admin
    found = {k: int(v) for k, v in re.findall(r"\{ key: '([^']+)', version: (\d+)", nurse)}
    assert catalogue.NURSE_SECTIONS == found


def test_released_needs_every_box() -> None:
    rows = _rows()
    assert rules.released(rows)
    assert not rules.released(rows[1:])
    assert not rules.released(_rows(passed=False))
    rows[0].version -= 1
    assert not rules.released(rows)


def test_each_android_app_only_tests_itself() -> None:
    assert rules.current_version("androidNurse", "admin", "/") is None
    assert rules.current_version("androidAdmin", "nurse", "today") is None
    assert rules.current_version("phoneBrowser", "nurse", "today") is not None
