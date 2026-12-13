import pytest

from app.core import config
from app.modules.feedback import service


@pytest.fixture
def frontend_url(monkeypatch):
    def set_url(value: str) -> None:
        settings = config.Settings(frontend_url=value)
        monkeypatch.setattr(service, "get_settings", lambda: settings)

    return set_url


def test_public_link_is_absolute(frontend_url) -> None:
    frontend_url("https://site.example")
    assert service.public_link("my-form") == "https://site.example/feedback/my-form"
    assert service.public_link("my-form", "tok123") == "https://site.example/feedback/my-form?t=tok123"


def test_public_link_ignores_trailing_slash(frontend_url) -> None:
    frontend_url("https://site.example//")
    assert service.public_link("my-form") == "https://site.example/feedback/my-form"


def test_public_link_is_empty_when_url_not_configured(frontend_url) -> None:
    frontend_url("")
    assert service.public_link("my-form", "tok123") == ""
