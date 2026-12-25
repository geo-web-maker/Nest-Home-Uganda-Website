import pytest

pytest.importorskip("beanie")

from app.modules.users import service  # noqa: E402


class _S:
    def __init__(self, admin, nurse="", frontend=None):
        self.frontend_url = frontend if frontend is not None else admin
        self.nurse_frontend_url = nurse
        self.admin_url = admin


def test_nurse_link_uses_nurse_url_when_set(monkeypatch):
    monkeypatch.setattr(service, "get_settings", lambda: _S("https://bhcug.com/", "https://nurse.bhcug.com/"))
    assert service._link("t", purpose="invite", nurse=True) == "https://nurse.bhcug.com/set-password?token=t&purpose=invite"
    assert service._link("t", purpose="invite").startswith("https://bhcug.com/admin/set-password")


def test_nurse_link_falls_back_to_admin_url(monkeypatch):
    monkeypatch.setattr(service, "get_settings", lambda: _S("https://bhcug.com", ""))
    assert service._link("t", nurse=True).startswith("https://bhcug.com/admin/set-password")


def test_nurse_link_delivery_is_selected_from_user_kind(monkeypatch):
    monkeypatch.setattr(service, "get_settings", lambda: _S("https://bhcug.com", "https://nurse.bhcug.com"))
    assert service._link("t", nurse=True) == "https://nurse.bhcug.com/set-password?token=t&purpose=reset"


def test_staff_link_uses_a_standalone_admin_origin_without_a_path_prefix(monkeypatch):
    monkeypatch.setattr(
        service,
        "get_settings",
        lambda: _S("https://admin.bhcug.com", frontend="https://bhcug.com"),
    )
    assert service._link("t").startswith("https://admin.bhcug.com/set-password")
