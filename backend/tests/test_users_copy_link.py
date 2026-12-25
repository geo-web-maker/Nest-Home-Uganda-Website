"""The "link" delivery shows a set-password link to the admin instead of sending it."""

from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.modules.users import service as users_service
from app.modules.users.schemas import ResetIn, UserInvite


def _user() -> SimpleNamespace:
    return SimpleNamespace(is_test=False, name="Ajaro Manuela")


@pytest.fixture
def issued_link(monkeypatch):
    calls = {"issued": 0, "emailed": 0, "texted": 0}

    async def fake_issue(*_args, **_kwargs):
        calls["issued"] += 1
        return "raw-token"

    async def fake_email(*_args, **_kwargs):
        calls["emailed"] += 1
        return True

    async def fake_sms(*_args, **_kwargs):
        calls["texted"] += 1
        return True

    monkeypatch.setattr(users_service, "_issue_link", fake_issue)
    monkeypatch.setattr(users_service, "_send_link", fake_email)
    monkeypatch.setattr(users_service, "_send_sms_link", fake_sms)
    monkeypatch.setattr(
        users_service,
        "_link",
        lambda raw, *, purpose="reset", nurse=False: (
            f"https://admin.test/set-password?token={raw}&purpose={purpose}"
        ),
    )
    return calls


async def test_link_channel_returns_the_link_without_emailing_or_texting(issued_link):
    out: dict[str, str] = {}
    temp, result = await users_service._deliver(_user(), ["link"], invite=False, minutes=60, issued=out)
    assert temp is None
    assert result == {"link": "shown"}
    assert out["link"] == "https://admin.test/set-password?token=raw-token&purpose=reset"
    assert issued_link == {"issued": 1, "emailed": 0, "texted": 0}


async def test_an_invite_link_uses_the_invite_purpose(issued_link):
    out: dict[str, str] = {}
    await users_service._deliver(_user(), ["link"], invite=True, minutes=60, issued=out)
    assert out["link"].endswith("purpose=invite")


async def test_email_and_link_share_one_issued_token(issued_link):
    out: dict[str, str] = {}
    _, result = await users_service._deliver(_user(), ["email", "link"], invite=False, minutes=60, issued=out)
    assert result == {"email": "sent", "link": "shown"}
    assert issued_link["issued"] == 1


async def test_no_link_is_returned_when_it_was_not_chosen(issued_link):
    out: dict[str, str] = {}
    await users_service._deliver(_user(), ["email"], invite=False, minutes=60, issued=out)
    assert "link" not in out


def test_the_link_option_is_accepted_and_unknown_options_are_not():
    assert ResetIn(delivery=["link"]).delivery == ["link"]
    assert len(UserInvite(name="Ab", email="a@example.test", delivery=["email", "sms", "temp_password", "link"]).delivery) == 4
    with pytest.raises(ValidationError):
        ResetIn(delivery=["carrier_pigeon"])
