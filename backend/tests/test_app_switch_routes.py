"""The app-switch routes must be mounted; /auth/app-access answered 404 when they were not."""

from app.registry import DOCUMENT_MODELS, ROUTERS
from app.modules.auth.models import AppHandoff


def _paths() -> set[str]:
    return {route.path for router in ROUTERS for route in router.routes}


def test_app_access_and_handoff_routes_are_mounted():
    paths = _paths()
    for path in ("/auth/app-access", "/auth/handoff", "/auth/handoff/check", "/auth/handoff/redeem", "/auth/auto-sso"):
        assert path in paths, f"{path} is not registered"


def test_handoff_model_is_registered_with_beanie():
    assert AppHandoff in DOCUMENT_MODELS
