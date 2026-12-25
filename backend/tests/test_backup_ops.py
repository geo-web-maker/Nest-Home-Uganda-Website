from __future__ import annotations

from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException

from app.core.config import get_settings
from app.modules.app_releases import github_builds
from app.modules.care_ops import backup_health, router as care_router


@pytest.fixture
def github_config(monkeypatch):
    monkeypatch.setenv("NEST_GITHUB_REPO", "acme/nest")
    monkeypatch.setenv("NEST_GITHUB_TOKEN", "ghp_do_not_leak")
    monkeypatch.setenv("NEST_GITHUB_BRANCH", "main")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def github_response(method: str, path: str, **overrides) -> httpx.Response:
    if path.endswith("/actions/workflows/backup.yml") and method == "GET":
        return httpx.Response(200, json={"state": "active", "html_url": "https://github.com/acme/nest/actions/workflows/backup.yml"})
    if path.endswith("/actions/secrets"):
        names = github_builds.BACKUP_REQUIRED_SECRETS + github_builds.BACKUP_OPTIONAL_SECRETS
        return httpx.Response(200, json={"secrets": [{"name": name} for name in names]})
    if path.endswith("/actions/variables"):
        return httpx.Response(200, json={"variables": [{"name": "BACKUP_MAX_AGE_HOURS"}]})
    if path.endswith("/actions/workflows/backup.yml/runs"):
        return httpx.Response(200, json={"workflow_runs": [{
            "id": 88, "run_number": 12, "status": "completed", "conclusion": "success",
            "event": "schedule", "created_at": "2026-12-15T00:30:00Z",
            "updated_at": "2026-12-15T00:40:00Z", "html_url": "https://github.com/acme/nest/actions/runs/88",
        }]})
    return httpx.Response(204)


async def test_github_backup_health_checks_workflow_secret_names_variables_and_runs(github_config, monkeypatch):
    calls = []

    async def request(method, path, **kwargs):
        calls.append((method, path, kwargs))
        return github_response(method, path)

    monkeypatch.setattr(github_builds, "_request", request)
    status = await github_builds.backup_workflow_health()

    assert status["status"] == "ready"
    assert status["workflow"]["status"] == "ready"
    assert all(item["present"] for item in status["secrets"]["required"])
    assert status["variables"]["optional"][-1] == {"name": "BACKUP_MAX_AGE_HOURS", "present": True}
    assert status["runs"][0]["conclusion"] == "success"
    # Secret values are never requested, returned or included in diagnostics.
    assert "ghp_do_not_leak" not in repr(status)
    assert "secret" not in repr(calls).lower() or all("Authorization" not in repr(call) for call in calls)
    assert any(path.endswith("/actions/secrets") for _, path, _ in calls)


async def test_github_backup_health_reports_missing_required_secret_names(github_config, monkeypatch):
    async def request(method, path, **kwargs):
        if path.endswith("/actions/workflows/backup.yml"):
            return httpx.Response(200, json={"state": "active"})
        if path.endswith("/actions/secrets"):
            return httpx.Response(200, json={"secrets": [{"name": "B2_ENDPOINT"}]})
        if path.endswith("/actions/variables"):
            return httpx.Response(200, json={"variables": []})
        return httpx.Response(200, json={"workflow_runs": []})

    monkeypatch.setattr(github_builds, "_request", request)
    status = await github_builds.backup_workflow_health()
    assert status["status"] == "missing"
    assert "BACKUP_PASSPHRASE" in status["secrets"]["missing"]
    assert "BACKUP_SOURCE_URI_PRIMARY" in status["secrets"]["missing"]


async def test_github_secret_read_permission_failure_is_unknown_not_missing(github_config, monkeypatch):
    async def request(method, path, **kwargs):
        if path.endswith("/actions/workflows/backup.yml"):
            return httpx.Response(200, json={"state": "active"})
        if path.endswith("/actions/secrets"):
            return httpx.Response(403, json={"message": "forbidden"})
        if path.endswith("/actions/variables"):
            return httpx.Response(403, json={"message": "forbidden"})
        return httpx.Response(403, json={"message": "forbidden"})

    monkeypatch.setattr(github_builds, "_request", request)
    status = await github_builds.backup_workflow_health()
    assert status["secrets"]["status"] == "unknown"
    assert status["secrets"]["missing"] == []
    assert status["status"] == "warning"


async def test_github_backup_dispatch_sends_confirmed_branch_and_force_input(github_config, monkeypatch):
    seen = []

    async def request(method, path, **kwargs):
        seen.append((method, path, kwargs.get("json")))
        return httpx.Response(204)

    monkeypatch.setattr(github_builds, "_request", request)
    result = await github_builds.dispatch_backup_workflow(force=True)
    assert result["status"] == "requested"
    assert result["force"] is True
    assert seen == [(
        "POST", "/repos/acme/nest/actions/workflows/backup.yml/dispatches",
        {"ref": "main", "inputs": {"force": "true"}},
    )]


async def test_github_backup_dispatch_permission_error_is_actionable_and_secret_safe(github_config, monkeypatch):
    async def request(method, path, **kwargs):
        return httpx.Response(403, json={"message": "forbidden"})

    monkeypatch.setattr(github_builds, "_request", request)
    with pytest.raises(HTTPException) as err:
        await github_builds.dispatch_backup_workflow(force=False)
    assert err.value.status_code == 502
    assert "Actions: write" in err.value.detail
    assert "ghp_do_not_leak" not in err.value.detail


async def test_internal_health_is_live_and_secret_safe(monkeypatch):
    settings = SimpleNamespace(
        b2_endpoint="https://s3.eu-central-003.backblazeb2.com", b2_key="secret", b2_secret="secret",
        backup_bucket="bucket", backup_passphrase="backup-passphrase-value-not-for-output", mongodb_uri="mongodb://private-host/db",
        backup_enabled=True, scheduler_enabled=True, backup_hour=1, backup_minute=30,
        backup_max_age_hours=20, tz="Africa/Kampala", github_repo="acme/nest", github_token="token",
    )

    async def yes():
        return True

    async def storage(_settings):
        return "ready", "Read-only bucket probe passed."

    async def markers(_settings):
        return {
            "primary": {"finished_at": "2026-12-15T00:00:00+00:00", "age_seconds": 60,
                        "fresh": True, "source": "backend", "documents": 5},
            "care": {"finished_at": "2026-12-15T00:00:00+00:00", "age_seconds": 60,
                     "fresh": True, "source": "backend", "documents": 3},
        }

    async def github():
        return {"configured": True, "status": "ready"}

    monkeypatch.setattr(backup_health.db, "ping", yes)
    monkeypatch.setattr(backup_health.db, "ping_care", yes)
    monkeypatch.setattr(backup_health, "_storage_access", storage)
    monkeypatch.setattr(backup_health, "_last_backups", markers)
    monkeypatch.setattr(backup_health.github_builds, "backup_workflow_health", github)

    result = await backup_health.build_backup_health(settings, scheduler_running=True)
    assert result["internal"]["ready"] is True
    assert result["internal"]["last_backups"]["primary"]["fresh"] is True
    assert result["internal"]["checks"][0]["status"] == "ready"
    assert result["github"]["status"] == "ready"
    assert "backup-passphrase-value-not-for-output" not in repr(result)
    assert "mongodb://private-host/db" not in repr(result)


async def test_internal_health_database_ping_exceptions_are_reported_not_raised(monkeypatch):
    settings = SimpleNamespace(
        b2_endpoint="https://s3.example.com", b2_key="k", b2_secret="s", backup_bucket="b",
        backup_passphrase="p", mongodb_uri="mongodb://db", backup_enabled=True,
        scheduler_enabled=False, backup_hour=1, backup_minute=30, backup_max_age_hours=20,
        tz="Africa/Kampala", github_repo="", github_token="",
    )

    async def unavailable():
        raise RuntimeError("connection URI must not leak")

    async def storage(_settings):
        return "ready", "Bucket reachable."

    async def markers(_settings):
        return {"primary": None, "care": None}

    monkeypatch.setattr(backup_health.db, "ping", unavailable)
    monkeypatch.setattr(backup_health.db, "ping_care", unavailable)
    monkeypatch.setattr(backup_health, "_storage_access", storage)
    monkeypatch.setattr(backup_health, "_last_backups", markers)

    result = await backup_health.build_backup_health(settings, include_github=False)
    database = next(item for item in result["internal"]["checks"] if item["key"] == "database")
    assert database["status"] == "failed"
    assert "connection URI" not in repr(result)


async def test_internal_backup_route_requires_confirmation_before_running(monkeypatch):
    async def should_not_run(*args, **kwargs):
        pytest.fail("backup must not run without confirmation")

    monkeypatch.setattr("app.jobs.run_db_backup", should_not_run)
    with pytest.raises(HTTPException) as err:
        await care_router.run_internal_backup_test(
            care_router.BackupTestBody(confirm=False), principal=SimpleNamespace(user_id="a" * 24)
        )
    assert err.value.status_code == 422


async def test_internal_backup_route_runs_only_after_preflight(monkeypatch):
    monkeypatch.setenv("NEST_BACKUP_ENABLED", "true")
    get_settings.cache_clear()

    async def ready(*args, **kwargs):
        return {"internal": {"checks": [
            {"key": key, "status": "ready"} for key in ("config", "database", "storage", "encryption")
        ]}}

    async def result(*args, **kwargs):
        return {"primary": {"status": "succeeded", "documents": 9}}

    async def no_audit(*args, **kwargs):
        return None

    monkeypatch.setattr(care_router, "build_backup_health", ready)
    monkeypatch.setattr("app.jobs.run_db_backup", result)
    monkeypatch.setattr(care_router, "audit", no_audit)
    response = await care_router.run_internal_backup_test(
        care_router.BackupTestBody(confirm=True), principal=SimpleNamespace(user_id="a" * 24)
    )
    assert response["status"] == "succeeded"
    assert response["results"]["primary"]["documents"] == 9
    get_settings.cache_clear()


async def test_github_dispatch_route_requires_confirmation(monkeypatch):
    async def should_not_dispatch(**kwargs):
        pytest.fail("GitHub workflow must not dispatch without confirmation")

    monkeypatch.setattr(github_builds, "dispatch_backup_workflow", should_not_dispatch)
    with pytest.raises(HTTPException) as err:
        await care_router.dispatch_github_backup_test(
            care_router.BackupTestBody(confirm=False), principal=SimpleNamespace(user_id="a" * 24)
        )
    assert err.value.status_code == 422


async def test_internal_health_marks_stale_and_missing_markers_as_attention(monkeypatch):
    settings = SimpleNamespace(
        b2_endpoint="https://s3.example.com", b2_key="k", b2_secret="s", backup_bucket="b",
        backup_passphrase="p", mongodb_uri="mongodb://db", backup_enabled=True,
        scheduler_enabled=True, backup_hour=1, backup_minute=30, backup_max_age_hours=20,
        tz="Africa/Kampala", github_repo="", github_token="",
    )

    async def yes():
        return True

    async def storage(_settings):
        return "ready", "Bucket reachable."

    async def markers(_settings):
        return {
            "primary": {"finished_at": "2026-12-13T00:00:00+00:00", "age_seconds": 200000,
                        "fresh": False, "source": "backend", "documents": 5},
            "care": None,
        }

    monkeypatch.setattr(backup_health.db, "ping", yes)
    monkeypatch.setattr(backup_health.db, "ping_care", yes)
    monkeypatch.setattr(backup_health, "_storage_access", storage)
    monkeypatch.setattr(backup_health, "_last_backups", markers)

    result = await backup_health.build_backup_health(settings, scheduler_running=True, include_github=False)
    statuses = {item["key"]: item["status"] for item in result["internal"]["checks"]}
    assert statuses["last-primary"] == "warning"
    assert statuses["last-care"] == "missing"
    assert result["internal"]["ready"] is False  # stale or missing markers make overall backup health unhealthy
