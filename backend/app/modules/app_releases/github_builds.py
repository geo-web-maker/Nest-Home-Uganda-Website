"""Start and watch release builds on GitHub from the admin app.

A build starts by creating the release tag on the default branch; the tag workflows then
build, sign, upload and publish. Nothing here can touch code, secrets or other workflows.
"""

import re
from typing import Any

import httpx
from fastapi import HTTPException

from app.core.config import get_settings
from app.modules.app_releases import planner, rules

API = "https://api.github.com"
SEMVER = re.compile(r"^\d+\.\d+\.\d+$")
# target -> (tag prefix, package.json path, label)
TARGETS: dict[str, tuple[str, str, str]] = {
    "nurse-apk": ("nurse-v", "nurse/package.json", "Nurse Android app"),
    "admin-apk": ("admin-v", "admin/package.json", "Admin Android app"),
    "nurse-web": ("nurse-web-v", "nurse/package.json", "Nurse web update"),
    "admin-web": ("admin-web-v", "admin/package.json", "Admin web update"),
}
TAG_RE = re.compile(r"^(nurse|admin)(-web)?-v\d+\.\d+\.\d+$")


def _config() -> tuple[str, str, str]:
    s = get_settings()
    if not s.github_repo or not s.github_token or "/" not in s.github_repo:
        raise HTTPException(
            status_code=503,
            detail="GitHub is not set up. Set NEST_GITHUB_REPO and NEST_GITHUB_TOKEN "
            "on the backend.",
        )
    return s.github_repo, s.github_token, s.github_branch or "main"


def _headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "nest-admin-builds",
    }


async def _request(method: str, path: str, **kwargs: Any) -> httpx.Response:
    _, token, _ = _config()
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
            return await client.request(method, f"{API}{path}", headers=_headers(token), **kwargs)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="GitHub could not be reached") from exc


def _fail(response: httpx.Response, what: str) -> HTTPException:
    if response.status_code in (401, 403):
        return HTTPException(
            status_code=502,
            detail=f"GitHub refused the token while {what}. "
            "Check it is valid and has access to the repository.",
        )
    if response.status_code == 404:
        return HTTPException(
            status_code=502, detail=f"GitHub could not find the repository or file while {what}."
        )
    return HTTPException(
        status_code=502, detail=f"GitHub returned {response.status_code} while {what}."
    )


AUTO_WORKFLOW = "web-bundle-release"


def summarise_run(run: dict[str, Any]) -> dict[str, Any] | None:
    ref = run.get("head_branch") or ""
    is_tag_build = bool(TAG_RE.match(ref))
    # A push to the branch that the web workflow publishes by itself is a build too.
    is_auto_web = run.get("name") == AUTO_WORKFLOW and not is_tag_build
    if run.get("event") != "push" or not (is_tag_build or is_auto_web):
        return None
    sha = str(run.get("head_sha") or "")[:7]
    tag = ref if is_tag_build else f"web update ({ref} {sha})".replace(" )", ")")
    status, conclusion = run.get("status"), run.get("conclusion")
    if status in ("queued", "waiting", "pending", "requested"):
        state = "queued"
    elif status == "in_progress":
        state = "running"
    elif conclusion == "success":
        state = "succeeded"
    elif conclusion in ("cancelled", "skipped"):
        state = "cancelled"
    else:
        state = "failed"
    return {
        "id": run["id"],
        "run_number": run.get("run_number"),
        "tag": tag,
        "name": run.get("name") or tag,
        "state": state,
        "created_at": run.get("created_at"),
        "updated_at": run.get("updated_at"),
        "url": run.get("html_url"),
    }


async def list_builds(limit: int = 15) -> dict[str, Any]:
    repo, _, _ = _config()
    response = await _request(
        "GET", f"/repos/{repo}/actions/runs", params={"per_page": 50, "event": "push"}
    )
    if response.status_code != 200:
        raise _fail(response, "reading build runs")
    items = [r for r in (summarise_run(x) for x in response.json().get("workflow_runs", [])) if r]
    return {"repo": repo, "items": items[:limit]}


APPS = ("nurse", "admin")


def _kind(target: str) -> str:
    return "web" if target.endswith("-web") else "apk"


def _app(target: str) -> str:
    return target.split("-", 1)[0]


async def build_versions() -> dict[str, Any]:
    """Current version per app and the version the next build of each kind will get.

    Numbers come from the releases that were really published, not from package.json:
    ``next.apk`` is the next whole number (2.0.0), ``next.web`` the next counter step of the
    current app (1.0.7 -> 1.0.8). ``next.web`` is None when the 99.99 counter is full.
    """
    apps: dict[str, Any] = {}
    for app in APPS:
        planned = await planner.plan(app)
        apps[app] = {
            "current": planned["current_web"] or planned["current_apk"] or "0.0.0",
            "current_apk": planned["current_apk"],
            "current_web": planned["current_web"],
            "next": {"apk": planned["next_apk"], "web": planned["next_web"]},
        }
    return {"apps": apps}


async def _tag_exists(repo: str, tag: str) -> bool:
    existing = await _request("GET", f"/repos/{repo}/git/ref/tags/{tag}")
    if existing.status_code == 200:
        return True
    if existing.status_code != 404:
        raise _fail(existing, "checking the tag")
    return False


async def _tag_is_building(repo: str, tag: str) -> bool:
    response = await _request(
        "GET", f"/repos/{repo}/actions/runs", params={"per_page": 50, "event": "push"}
    )
    if response.status_code != 200:
        raise _fail(response, "checking running builds")
    return any(
        r.get("head_branch") == tag
        and r.get("status") in ("queued", "waiting", "pending", "requested", "in_progress")
        for r in response.json().get("workflow_runs", [])
    )


async def _clear_failed_tag(repo: str, tag: str) -> None:
    """A tag with no published release is a failed build: remove it so the number is retried."""
    if await _tag_is_building(repo, tag):
        raise HTTPException(
            status_code=409, detail=f"{tag} is still building. Wait for it to finish."
        )
    deleted = await _request("DELETE", f"/repos/{repo}/git/refs/tags/{tag}")
    if deleted.status_code not in (204, 404):
        raise _fail(deleted, "removing the tag of the failed build")


async def start_builds(items: list[tuple[str, str]]) -> list[dict[str, Any]]:
    """Start several builds at once.

    The version is chosen by the server (see build_versions); an item may pass it only to
    confirm it. Everything is checked first and nothing is changed if any item is invalid.
    The tag is created on the head of the branch and the tag workflow builds, signs and
    publishes it, taking the version from the tag. A failure while writing is reported on its
    item and does not stop the others.
    """
    if not items:
        raise HTTPException(status_code=422, detail="Choose at least one build")
    seen: dict[str, str] = {}
    for target, version in items:
        if target not in TARGETS:
            raise HTTPException(status_code=422, detail="Unknown build target")
        if version and not SEMVER.match(version):
            raise HTTPException(status_code=422, detail="Version must look like 1.2.3")
        app = _app(target)
        if app in seen:
            raise HTTPException(
                status_code=422,
                detail=f"Choose either the {app} Android app or its web update, not both. "
                "A new Android app already includes the latest screens.",
            )
        seen[app] = target
    repo, _, branch = _config()
    plans: list[dict[str, Any]] = []
    for target, requested in items:
        prefix, _, label = TARGETS[target]
        planned = await planner.plan(_app(target))
        kind = _kind(target)
        version = planned["next_apk"] if kind == "apk" else planned["next_web"]
        if not version:
            raise HTTPException(
                status_code=409,
                detail=f"{label}: the web counter is full. Build a new Android app to restart it.",
            )
        try:
            if requested:
                rules.check_build_version(kind, str(version), requested)
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=f"{label}: {exc}") from exc
        plans.append(
            {
                "target": target,
                "version": str(version),
                "tag": f"{prefix}{version}",
                "label": label,
                "stale": await _tag_exists(repo, f"{prefix}{version}"),
            }
        )
    results: list[dict[str, Any]] = []
    for plan in plans:
        try:
            if plan["stale"]:
                await _clear_failed_tag(repo, plan["tag"])
            head = await _request("GET", f"/repos/{repo}/git/ref/heads/{branch}")
            if head.status_code != 200:
                raise _fail(head, f"reading branch {branch}")
            sha = head.json()["object"]["sha"]
            created = await _request(
                "POST",
                f"/repos/{repo}/git/refs",
                json={"ref": f"refs/tags/{plan['tag']}", "sha": sha},
            )
            if created.status_code == 422:
                raise HTTPException(status_code=409, detail=f"Tag {plan['tag']} already exists.")
            if created.status_code != 201:
                raise _fail(created, "creating the tag")
            results.append(
                {
                    "target": plan["target"],
                    "tag": plan["tag"],
                    "sha": sha,
                    "version": plan["version"],
                    "ok": True,
                    "error": None,
                }
            )
        except HTTPException as exc:
            results.append(
                {
                    "target": plan["target"],
                    "tag": plan["tag"],
                    "sha": None,
                    "version": plan["version"],
                    "ok": False,
                    "error": exc.detail,
                }
            )
    return results


async def start_build(target: str, version: str) -> dict[str, Any]:
    """Single-build convenience used by older callers."""
    (result,) = await start_builds([(target, version)])
    if not result["ok"]:
        raise HTTPException(status_code=502, detail=result["error"])
    return {"tag": result["tag"], "sha": result["sha"], "target": target}


BACKUP_WORKFLOW = "backup.yml"
BACKUP_REQUIRED_SECRETS = (
    "B2_ENDPOINT", "B2_KEY", "B2_SECRET", "BACKUP_BUCKET",
    "BACKUP_PASSPHRASE", "BACKUP_SOURCE_URI_PRIMARY",
)
BACKUP_OPTIONAL_SECRETS = ("BACKUP_SOURCE_URI_CARE",)
BACKUP_OPTIONAL_VARIABLES = (
    "BACKUP_SOURCE_DB_PRIMARY", "BACKUP_SOURCE_DB_CARE", "BACKUP_MAX_AGE_HOURS",
)


def _backup_repo() -> str:
    repo, _, _ = _config()
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo):
        raise HTTPException(status_code=503, detail="NEST_GITHUB_REPO must use owner/repository format.")
    return repo


def _named_rows(response: httpx.Response, field: str) -> tuple[str, set[str], str]:
    if response.status_code == 200:
        try:
            payload = response.json()
            rows = payload.get(field, []) if isinstance(payload, dict) else []
            names = {str(row.get("name", "")) for row in rows if isinstance(row, dict) and row.get("name")}
        except (ValueError, AttributeError, TypeError):
            return "unknown", set(), "GitHub returned an unreadable names response."
        return "ready", names, "Names are visible; GitHub never returns secret values."
    if response.status_code in (401, 403):
        return "unknown", set(), "GitHub token cannot list these names. Add the corresponding read permission to verify presence."
    return "unknown", set(), f"GitHub returned {response.status_code}; names could not be checked."


async def backup_workflow_health() -> dict[str, Any]:
    """Return the backup workflow state and secret/variable *names* only."""
    settings = get_settings()
    if not settings.github_repo or not settings.github_token:
        return {
            "configured": False, "repository": settings.github_repo or None,
            "status": "missing", "detail": "Set NEST_GITHUB_REPO and NEST_GITHUB_TOKEN on the backend.",
            "workflow": {"status": "missing", "name": BACKUP_WORKFLOW},
            "secrets": {
                "status": "unknown", "detail": "Configure NEST_GITHUB_REPO and NEST_GITHUB_TOKEN before GitHub can be checked.",
                "required": [{"name": name, "present": None} for name in BACKUP_REQUIRED_SECRETS],
                "optional": [{"name": name, "present": None} for name in BACKUP_OPTIONAL_SECRETS],
                "missing": [], "optional_missing": [],
            },
            "variables": {
                "status": "unknown", "detail": "Configure NEST_GITHUB_REPO and NEST_GITHUB_TOKEN before GitHub can be checked.",
                "optional": [{"name": name, "present": None} for name in BACKUP_OPTIONAL_VARIABLES], "present": [],
            },
            "runs": [], "runs_status": "unknown",
        }
    try:
        repo = _backup_repo()
    except HTTPException as exc:
        return {
            "configured": True, "repository": settings.github_repo or None,
            "status": "failed", "detail": str(exc.detail),
            "workflow": {"status": "unknown", "name": BACKUP_WORKFLOW},
            "secrets": {
                "status": "unknown", "detail": "GitHub could not verify secret names with the current connection.",
                "required": [{"name": name, "present": None} for name in BACKUP_REQUIRED_SECRETS],
                "optional": [{"name": name, "present": None} for name in BACKUP_OPTIONAL_SECRETS],
                "missing": [], "optional_missing": [],
            },
            "variables": {
                "status": "unknown", "detail": "GitHub could not verify variable names with the current connection.",
                "optional": [{"name": name, "present": None} for name in BACKUP_OPTIONAL_VARIABLES], "present": [],
            },
            "runs": [], "runs_status": "unknown",
        }
    try:
        workflow_response = await _request("GET", f"/repos/{repo}/actions/workflows/{BACKUP_WORKFLOW}")
    except HTTPException as exc:
        return {"configured": True, "repository": repo, "status": "failed",
                "detail": str(exc.detail), "workflow": {"status": "unknown", "name": BACKUP_WORKFLOW},
                "secrets": {
                    "status": "unknown", "detail": "GitHub could not verify secret names with the current connection.",
                    "required": [{"name": name, "present": None} for name in BACKUP_REQUIRED_SECRETS],
                    "optional": [{"name": name, "present": None} for name in BACKUP_OPTIONAL_SECRETS],
                    "missing": [], "optional_missing": [],
                },
                "variables": {
                    "status": "unknown", "detail": "GitHub could not verify variable names with the current connection.",
                    "optional": [{"name": name, "present": None} for name in BACKUP_OPTIONAL_VARIABLES], "present": [],
                }, "runs": [], "runs_status": "unknown"}

    if workflow_response.status_code == 200:
        workflow_data = workflow_response.json()
        workflow_state = "ready" if workflow_data.get("state") == "active" else "warning"
        workflow_detail = "Workflow file is present and enabled." if workflow_state == "ready" else "Workflow exists but is disabled."
        workflow = {"status": workflow_state, "name": BACKUP_WORKFLOW,
                    "state": workflow_data.get("state"), "url": workflow_data.get("html_url")}
    elif workflow_response.status_code == 404:
        workflow_state, workflow_detail = "missing", "backup.yml was not found in the configured repository."
        workflow = {"status": workflow_state, "name": BACKUP_WORKFLOW}
    elif workflow_response.status_code in (401, 403):
        workflow_state, workflow_detail = "unknown", "GitHub refused workflow access. Check Actions: read permission."
        workflow = {"status": workflow_state, "name": BACKUP_WORKFLOW}
    else:
        workflow_state, workflow_detail = "failed", f"GitHub returned {workflow_response.status_code} while reading the workflow."
        workflow = {"status": workflow_state, "name": BACKUP_WORKFLOW}

    try:
        secrets_response = await _request("GET", f"/repos/{repo}/actions/secrets", params={"per_page": 100})
        secrets_status, secret_names, secrets_detail = _named_rows(secrets_response, "secrets")
    except HTTPException:
        secrets_status, secret_names, secrets_detail = "unknown", set(), "GitHub secret names could not be checked with the current connection."
    missing_secrets = [name for name in BACKUP_REQUIRED_SECRETS if name not in secret_names] if secrets_status == "ready" else []
    optional_missing = [name for name in BACKUP_OPTIONAL_SECRETS if name not in secret_names] if secrets_status == "ready" else []

    try:
        variables_response = await _request("GET", f"/repos/{repo}/actions/variables", params={"per_page": 100})
        variables_status, variable_names, variables_detail = _named_rows(variables_response, "variables")
    except HTTPException:
        variables_status, variable_names, variables_detail = "unknown", set(), "GitHub variable names could not be checked with the current connection."

    try:
        runs_response = await _request("GET", f"/repos/{repo}/actions/workflows/{BACKUP_WORKFLOW}/runs", params={"per_page": 5})
        if runs_response.status_code == 200:
            runs = [{
                "id": run.get("id"), "run_number": run.get("run_number"),
                "status": run.get("status"), "conclusion": run.get("conclusion"),
                "event": run.get("event"), "created_at": run.get("created_at"),
                "updated_at": run.get("updated_at"), "url": run.get("html_url"),
            } for run in runs_response.json().get("workflow_runs", [])]
            runs_status = "ready"
        else:
            runs, runs_status = [], "unknown"
    except HTTPException:
        runs, runs_status = [], "unknown"

    required_present = secrets_status == "ready" and not missing_secrets
    overall = "ready" if workflow_state == "ready" and required_present else (
        "missing" if workflow_state == "missing" or missing_secrets else "warning"
    )
    detail = workflow_detail
    if secrets_status != "ready":
        detail += " Secret names are not visible with the current token permissions."
    elif missing_secrets:
        detail += " Some required repository secrets are missing."
    elif optional_missing:
        detail += " The care-database GitHub fallback is not enabled because its optional URI secret is absent."

    if runs:
        latest_run = runs[0]
        if latest_run.get("status") == "in_progress" or latest_run.get("status") in ("queued", "waiting", "pending", "requested"):
            if overall == "ready":
                overall = "warning"
            detail += " The most recent backup workflow run is still in progress."
        elif latest_run.get("status") == "completed" and latest_run.get("conclusion") not in ("success", "skipped"):
            overall = "failed"
            detail += f" The most recent backup workflow run concluded {latest_run.get('conclusion') or 'without a conclusion'}."

    return {
        "configured": True, "repository": repo, "status": overall, "detail": detail,
        "workflow": workflow,
        "secrets": {"status": secrets_status, "detail": secrets_detail,
                    "required": [{"name": name, "present": name in secret_names} for name in BACKUP_REQUIRED_SECRETS] if secrets_status == "ready" else [{"name": name, "present": None} for name in BACKUP_REQUIRED_SECRETS],
                    "optional": [{"name": name, "present": name in secret_names} for name in BACKUP_OPTIONAL_SECRETS] if secrets_status == "ready" else [{"name": name, "present": None} for name in BACKUP_OPTIONAL_SECRETS],
                    "missing": missing_secrets, "optional_missing": optional_missing},
        "variables": {"status": variables_status, "detail": variables_detail,
                      "optional": [{"name": name, "present": name in variable_names} for name in BACKUP_OPTIONAL_VARIABLES] if variables_status == "ready" else [{"name": name, "present": None} for name in BACKUP_OPTIONAL_VARIABLES],
                      "present": sorted(variable_names)},
        "runs": runs, "runs_status": runs_status,
    }


async def dispatch_backup_workflow(*, force: bool = True) -> dict[str, Any]:
    """Start the GitHub fallback. `force` deliberately opts into a real fresh backup."""
    repo = _backup_repo()
    _, _, branch = _config()
    response = await _request(
        "POST", f"/repos/{repo}/actions/workflows/{BACKUP_WORKFLOW}/dispatches",
        json={"ref": branch, "inputs": {"force": "true" if force else "false"}},
    )
    if response.status_code not in (200, 201, 204):
        if response.status_code in (401, 403):
            raise HTTPException(status_code=502, detail="GitHub refused the workflow dispatch. Add Actions: write permission to NEST_GITHUB_TOKEN.")
        if response.status_code == 404:
            raise HTTPException(status_code=502, detail="GitHub could not find backup.yml or the configured repository.")
        raise HTTPException(status_code=502, detail=f"GitHub returned {response.status_code} while starting the backup workflow.")
    try:
        payload = response.json() if response.content else {}
    except ValueError:
        payload = {}
    return {"status": "requested", "force": force, "repository": repo,
            "workflow_run_id": payload.get("workflow_run_id"),
            "url": payload.get("html_url") or payload.get("run_url") or f"https://github.com/{repo}/actions/workflows/{BACKUP_WORKFLOW}"}
