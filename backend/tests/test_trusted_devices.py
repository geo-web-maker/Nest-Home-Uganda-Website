"""The first two devices sign in with the password; later or removed ones need a code."""

from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.core.errors import ValidationFailed
from app.core.security import hash_password
from app.modules.auth import devices, service
from app.modules.auth.models import DeviceCode, RefreshToken, TrustedDevice, User

NOW = datetime(2026, 12, 27, 12, 0, tzinfo=UTC)


@pytest.fixture
async def user(mongo, monkeypatch):
    sent: list[str] = []

    async def deliver(_user, code):
        sent.append(code)
        return ["owner"]

    monkeypatch.setattr(devices, "_deliver", deliver)
    row = await User(name="A", email="a@example.test", password_hash="x").insert()
    object.__setattr__(row, "_sent", sent)
    return row


async def test_third_device_needs_a_code(user):
    assert await devices.recognise(user, "one", None, NOW, "app")
    assert await devices.recognise(user, "two", None, NOW, "app")
    assert not await devices.recognise(user, "three", None, NOW, "app")
    await devices.send_code(user, "three", NOW)
    await devices.send_code(user, "three", NOW + timedelta(seconds=5))  # cooldown: nothing new
    assert len(user._sent) == 1
    await devices.check_code(user, "three", user._sent[0], None, NOW, "app")
    assert await devices.recognise(user, "three", None, NOW, "app")
    with pytest.raises(ValidationFailed):
        await devices.check_code(user, "three", user._sent[0], None, NOW, "app")  # works once


async def test_attempts_run_out(user):
    await devices.send_code(user, "d", NOW)
    wrong = "000000" if user._sent[0] != "000000" else "111111"
    for _ in range(devices.MAX_ATTEMPTS):
        with pytest.raises(ValidationFailed):
            await devices.check_code(user, "d", wrong, None, NOW, "app")
    with pytest.raises(ValidationFailed):
        await devices.check_code(user, "d", user._sent[0], None, NOW, "app")


async def test_removed_device_keeps_its_place_and_needs_a_code(user):
    await devices.recognise(user, "one", None, NOW, "app")
    await devices.recognise(user, "two", None, NOW, "app")
    first = await TrustedDevice.find_one(TrustedDevice.device_hash == "one")
    await devices.remove(str(user.id), str(first.id))
    assert not await devices.recognise(user, "one", None, NOW, "app")
    assert not await devices.recognise(user, "three", None, NOW, "app")  # no free place reopens


async def test_sign_in_asks_for_the_code(user, monkeypatch):
    user.password_hash = hash_password("correct horse battery")
    await user.save()
    monkeypatch.setattr(get_settings(), "login_device_approval", True)

    async def sign_in(device, code=None):
        return await service.login(
            user.email, "correct horse battery", "ip", None, now=NOW, device_id=device * 16, device_code=code
        )

    for device in "ab":
        assert isinstance(await sign_in(device), service.Session)
    assert isinstance(await sign_in("c"), service.DeviceCodeRequired)
    assert isinstance(await sign_in("c", user._sent[-1]), service.Session)
    assert isinstance(await sign_in("c"), service.Session)


async def test_apps_and_browsers_have_their_own_places(user):
    for device in ("a1", "a2"):
        assert await devices.recognise(user, device, None, NOW, "app")
    for device in ("b1", "b2"):
        assert await devices.recognise(user, device, None, NOW, "browser")
    assert not await devices.recognise(user, "a3", None, NOW, "app")
    assert not await devices.recognise(user, "b3", None, NOW, "browser")
