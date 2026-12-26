import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.core.errors import AppError
from app.modules.guide_checks import catalogue, rules, service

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


def test_only_real_sections_can_be_closed() -> None:
    assert rules.known_section("admin", "/mail")
    assert rules.known_section("nurse", "today")
    assert not rules.known_section("admin", "today")
    assert not rules.known_section("other", "/mail")


@pytest.fixture
def store(monkeypatch: pytest.MonkeyPatch) -> dict:
    """Stands in for the two collections and the audit log."""
    closures: dict = {}
    audited: list[str] = []

    class Closure:
        def __init__(self, **data) -> None:
            self.__dict__.update(data)

        async def save(self) -> None:
            closures[self.id] = self

        async def delete(self) -> None:
            del closures[self.id]

        @staticmethod
        async def get(section: str):
            return closures.get(section)

        @staticmethod
        def find_all():
            return SimpleNamespace(to_list=_list(closures))

    def _list(rows: dict):
        async def to_list() -> list:
            return list(rows.values())

        return to_list

    async def record(_principal, action: str, *_args) -> None:
        audited.append(action)

    async def not_a_tester(_principal) -> bool:
        return False

    checks = SimpleNamespace(find_all=lambda: SimpleNamespace(to_list=_list({})))
    saved: dict = {}

    class Progress:
        def __init__(self, **data) -> None:
            self.__dict__.update(data)

        async def save(self) -> None:
            saved[self.id] = self

        @staticmethod
        def find(query: dict):
            mine = {k: v for k, v in saved.items() if v.user_id == query["user_id"]}
            return SimpleNamespace(to_list=_list(mine))

    monkeypatch.setattr(service, "GuideProgress", Progress)
    monkeypatch.setattr(service, "GuideClosure", Closure)
    monkeypatch.setattr(service, "GuideCheck", checks)
    monkeypatch.setattr(service.audit, "record", record)
    monkeypatch.setattr(service, "can_test", not_a_tester)
    return {"closures": closures, "audited": audited, "progress": saved}


async def test_sections_are_open_until_closed_and_can_be_reopened(store: dict) -> None:
    owner = SimpleNamespace(user_id="owner")
    before = await service.status(owner)
    assert before["open"] and before["closed"] == []

    for _ in range(2):  # closing twice is one change
        listed = await service.set_open(owner, app="admin", key="/mail", is_open=False)
    assert listed["closed"] == ["admin|/mail"]
    assert (await service.status(owner))["closed"] == ["admin|/mail"]

    listed = await service.set_open(owner, app="admin", key="/mail", is_open=True)
    assert listed["closed"] == []
    assert store["audited"] == ["guide.section_closed", "guide.section_opened"]


async def test_an_unknown_section_cannot_be_closed(store: dict) -> None:
    owner = SimpleNamespace(user_id="owner")
    with pytest.raises(AppError):
        await service.set_open(owner, app="admin", key="/nope", is_open=False)
    assert store["closures"] == {}


async def test_each_person_sees_only_their_own_progress(store: dict) -> None:
    one, two = SimpleNamespace(user_id="one"), SimpleNamespace(user_id="two")
    version = catalogue.ADMIN_TOUR_VERSION
    await service.record_progress(one, app="admin", key="/mail", version=version)
    assert (await service.status(one))["done"] == ["admin|/mail"]
    assert (await service.status(two))["done"] == []

    store["progress"]["one|admin|/mail"].version = version - 1
    assert await service.progress(one) == {"done": [], "updated": ["admin|/mail"]}
    with pytest.raises(AppError):
        await service.record_progress(one, app="admin", key="/mail", version=version - 1)
