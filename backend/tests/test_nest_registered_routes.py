"""Guards against the 404 seen on 2026-12-04: app-switch routers existed but were never registered."""

from app.registry import ROUTERS

REQUIRED = {
    ("GET", "/auth/app-access"),
    ("POST", "/auth/handoff"),
    ("POST", "/auth/handoff/check"),
    ("POST", "/auth/handoff/redeem"),
    ("POST", "/auth/refresh"),
    ("POST", "/auth/native/refresh"),
    ("GET", "/field/me"),
    ("GET", "/field/app/version"),
}


def _registered() -> set[tuple[str, str]]:
    found = set()
    for router in ROUTERS:
        for route in router.routes:
            for method in getattr(route, "methods", None) or ():
                found.add((method, route.path))
    return found


def test_app_switch_and_session_routes_are_registered():
    registered = _registered()
    missing = sorted(item for item in REQUIRED if item not in registered)
    assert not missing, f"routes missing from the registry: {missing}"
