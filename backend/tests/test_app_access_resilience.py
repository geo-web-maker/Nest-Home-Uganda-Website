"""/auth/app-access must stay cheap and must not fail just because download availability cannot be read."""

from types import SimpleNamespace

import pytest

from app.modules.auth import handoff_router as hr


class FakeRelease:
    calls = 0
    fail = False
    rows: list = []

    @classmethod
    def find(cls, *_args, **_kwargs):
        cls.calls += 1
        if cls.fail:
            raise RuntimeError("database unavailable")
        return SimpleNamespace(to_list=_to_list)


async def _to_list():
    return list(FakeRelease.rows)


@pytest.fixture(autouse=True)
def patched(monkeypatch):
    FakeRelease.calls, FakeRelease.fail = 0, False
    FakeRelease.rows = [SimpleNamespace(app="nurse")]
    hr.reset_app_access_cache()
    monkeypatch.setattr(hr, "AppRelease", FakeRelease)

    async def nurse_state(_user):
        return {"allowed": True, "reason": None}

    async def sso_state(_user):
        return {"effective_enabled": False}

    monkeypatch.setattr(hr, "nurse_app_state", nurse_state)
    monkeypatch.setattr(hr, "auto_sso_state", sso_state)
    yield
    hr.reset_app_access_cache()


USER = SimpleNamespace(scopes=["dashboard:view"], is_superadmin=False, is_test=False)


async def test_release_lookup_is_cached_between_calls():
    first = await hr._app_access(USER)
    second = await hr._app_access(USER)
    assert FakeRelease.calls == 1
    assert first["nurse"]["apk_available"] is True and first["admin"]["apk_available"] is False
    assert second["degraded"] is False


async def test_release_failure_degrades_instead_of_failing():
    FakeRelease.fail = True
    result = await hr._app_access(USER)
    assert result["degraded"] is True
    assert result["admin"]["allowed"] is True  # access decisions do not depend on release data
    assert result["nurse"]["apk_available"] is False


async def test_last_good_release_data_is_reused_when_lookup_fails_later(monkeypatch):
    await hr._app_access(USER)
    monkeypatch.setattr(hr, "_RELEASE_TTL_SECONDS", -1.0)  # force a refresh attempt
    FakeRelease.fail = True
    result = await hr._app_access(USER)
    assert result["degraded"] is True
    assert result["nurse"]["apk_available"] is True
