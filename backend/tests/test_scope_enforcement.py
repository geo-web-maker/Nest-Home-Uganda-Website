import inspect
"""BUILDER_INSTRUCTIONS 12.6 tests 1 and 2, generated from the registered routes.

A new admin endpoint without a scope fails here. These tests need no database:
authorisation is decided from the access token before any handler runs.
"""

import httpx
import pytest
from fastapi.routing import APIRoute

from app.core.deps import route_required_scopes
from app.core.totp_guard import require_totp_session
from app.modules.auth.scopes import ALL_SCOPE_IDS, read_scope_for
from app.registry import iter_api_routes
from tests.conftest import auth, make_token

FAKE_ID = "0" * 24
WRITE_METHODS = {"POST", "PATCH", "PUT", "DELETE"}
# Admin and field photo streams are the only exceptions: access is a short-lived HMAC URL,
# issued only after a scope/reach (or own-visit) check; the signature is verified in the handler.
SIGNED_PHOTO_STREAM = "/api/v1/admin/care/visits/{visit_id}/photos/{photo_id}/stream"
SIGNED_FIELD_PHOTO_STREAM = "/api/v1/field/visits/{visit_id}/photos/{photo_id}/stream"
SIGNED_PHOTO_STREAMS = {SIGNED_PHOTO_STREAM, SIGNED_FIELD_PHOTO_STREAM}
SUPERADMIN_ONLY_PATHS = {
    "/api/v1/admin/app-releases",
    "/api/v1/admin/app-releases/builds",
    "/api/v1/admin/app-releases/builds/versions",
}
# The test-account screen is superadmin plus verified authenticator session (a dependency, not a scope).
# Automatic-SSO controls use the same kind of dependency.
SUPERADMIN_TOTP_PREFIXES = (
    "/api/v1/admin/test-accounts",
    "/api/v1/admin/security/auto-sso",
    "/api/v1/admin/guide-checks",
)
# A GET that lists assignment candidates (users who could supervise a nurse). It is gated by
# nurses:write on purpose, so read-only staff cannot enumerate accounts.
WRITE_GATED_READS = {
    "/api/v1/admin/care/nurses/supervisor-options",
    "/api/v1/admin/agreements/{agreement_id}/link",  # reveals a live client link, so it needs write access
}


def superadmin_guarded(route: APIRoute) -> bool:
    """True if the route depends on a `_superadmin` guard that requires a TOTP session."""
    return any(
        getattr(dep.call, "__name__", "") == "_superadmin"
        and any(sub.call is require_totp_session for sub in dep.dependencies)
        for dep in route.dependant.dependencies
    )


def admin_cases() -> list[tuple[str, str]]:
    cases = []
    for path, route in iter_api_routes():
        if (
            path.startswith("/api/v1/admin") or path.startswith("/api/v1/field")
        ) and path not in SIGNED_PHOTO_STREAMS:
            for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
                cases.append((method, path))
    return cases


def write_cases() -> list[tuple[str, str]]:
    """Write endpoints that have a matching read scope (media:write has none)."""
    out = []
    for method, path in admin_cases():
        required = route_required_scopes(route_for(method, path)) or ()
        if method in WRITE_METHODS and any(read_scope_for(w) for w in required):
            out.append((method, path))
    return out


def route_for(method: str, path: str) -> APIRoute:
    return next(r for p, r in iter_api_routes() if p == path and method in r.methods)


def concrete(path: str) -> str:
    out = path
    while "{" in out:
        start, end = out.index("{"), out.index("}")
        out = out[:start] + FAKE_ID + out[end + 1 :]
    return out


async def call(client: httpx.AsyncClient, method: str, path: str, headers: dict) -> int:
    response = await client.request(method, concrete(path), headers=headers, json={})
    return response.status_code


def test_admin_routes_exist() -> None:
    paths = {p for _, p in admin_cases()}
    assert "/api/v1/admin/scopes" in paths
    assert "/api/v1/admin/services" in paths
    assert len(admin_cases()) >= 6


@pytest.mark.parametrize(("method", "path"), admin_cases())
def test_every_admin_route_declares_scopes(method: str, path: str) -> None:
    if path.startswith(SUPERADMIN_TOTP_PREFIXES):
        assert superadmin_guarded(route_for(method, path)), f"{method} {path} lacks the superadmin guard"
        return
    required = route_required_scopes(route_for(method, path))
    assert required, f"{method} {path} has no require_scopes dependency"
    assert set(required) <= ALL_SCOPE_IDS


@pytest.mark.parametrize(("method", "path"), admin_cases())
def test_read_and_write_split(method: str, path: str) -> None:
    if path.startswith(SUPERADMIN_TOTP_PREFIXES):
        return  # superadmin only, checked above
    required = route_required_scopes(route_for(method, path)) or ()
    if method == "GET" and path not in WRITE_GATED_READS:
        assert not any(s.endswith(":write") for s in required)
    if method in WRITE_METHODS:
        # Action-specific scopes are write capabilities too. They are intentionally
        # narrower than a broad module-wide :write grant (for example photos:hide).
        write_capabilities = (
            ":write",
            ":manage",
            ":hide",
            ":send",
            ":respond",
            ":approve",
            ":export",
            ":use",
            ":sign",
            ":void",
            ":templates",
            ":diagnostics",
        )
        assert any(s.endswith(write_capabilities) for s in required)


@pytest.mark.parametrize(("method", "path"), admin_cases())
async def test_no_token_is_401(client: httpx.AsyncClient, method: str, path: str) -> None:
    assert await call(client, method, path, {}) == 401


@pytest.mark.parametrize(("method", "path"), admin_cases())
async def test_garbage_token_is_401(client: httpx.AsyncClient, method: str, path: str) -> None:
    assert await call(client, method, path, auth("not.a.jwt")) == 401


@pytest.mark.parametrize(("method", "path"), admin_cases())
async def test_no_scopes_is_403(client: httpx.AsyncClient, method: str, path: str) -> None:
    assert await call(client, method, path, auth(make_token([]))) == 403


@pytest.mark.parametrize(("method", "path"), admin_cases())
async def test_unrelated_scope_is_403(client: httpx.AsyncClient, method: str, path: str) -> None:
    required = set(route_required_scopes(route_for(method, path)) or ())
    other = sorted(ALL_SCOPE_IDS - required)
    assert await call(client, method, path, auth(make_token(other))) == 403


@pytest.mark.parametrize(("method", "path"), write_cases())
async def test_read_scope_alone_cannot_write(
    client: httpx.AsyncClient, method: str, path: str
) -> None:
    required = route_required_scopes(route_for(method, path)) or ()
    reads = [r for w in required if (r := read_scope_for(w))]
    assert await call(client, method, path, auth(make_token(reads))) == 403


@pytest.mark.parametrize(("method", "path"), admin_cases())
async def test_exact_scopes_and_superadmin_pass_authorisation(
    client: httpx.AsyncClient, method: str, path: str
) -> None:
    """Passing means not 401 or 403. The handler may then fail (422, 404 or no database)."""
    required = list(route_required_scopes(route_for(method, path)) or ())
    scoped_headers = auth(make_token(required))
    if path in SUPERADMIN_ONLY_PATHS and method == "POST":
        response = await client.post(
            concrete(path),
            headers=scoped_headers,
            json=(
                {"target": "nurse-apk", "version": "1.0.0"}
                if path.endswith("/builds")
                else {
                    "id": "release-coverage-0001",
                    "platform": "android",
                    "version": "1.0.0",
                    "min_supported_version": "1.0.0",
                }
            ),
        )
        scoped_status = response.status_code
    else:
        scoped_status = await call(client, method, path, scoped_headers)
    # Some handlers also demand an authenticator (TOTP) session cookie, which a bare token cannot
    # carry, so they answer 403 (or 422 first when a body is required). For them the check is that
    # authentication itself succeeded; scope rejection is covered by the unrelated-scope and
    # read-scope-cannot-write tests, and the TOTP check by test_audit_totp_guard.
    totp_guarded = path.startswith(SUPERADMIN_TOTP_PREFIXES) or "totp" in inspect.getsource(route_for(method, path).endpoint).lower()
    superadmin_status = await call(client, method, path, auth(make_token([], superadmin=True)))
    if path in SUPERADMIN_ONLY_PATHS:
        assert scoped_status == 403, "a non-superadmin must not publish or list releases"
    elif totp_guarded:
        assert scoped_status != 401 and superadmin_status != 401
        return
    else:
        assert scoped_status not in (401, 403)
    assert superadmin_status not in (401, 403)


def test_signed_photo_stream_is_the_only_admin_path_without_a_scope_dependency() -> None:
    paths = {path for path, _ in iter_api_routes() if path.startswith("/api/v1/admin")}
    assert SIGNED_PHOTO_STREAM in paths
    unscoped = [
        path
        for path, route in iter_api_routes()
        if path.startswith("/api/v1/admin")
        and not path.startswith(SUPERADMIN_TOTP_PREFIXES)
        and route_required_scopes(route) is None
    ]
    assert unscoped == [SIGNED_PHOTO_STREAM]
