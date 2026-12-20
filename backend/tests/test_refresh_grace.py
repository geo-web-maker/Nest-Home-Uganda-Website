"""Refresh-token rotation: a just-rotated token may be replayed briefly; an old one still ends every session."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.core.errors import Unauthorised
from app.modules.auth import service

NOW = datetime(2026, 12, 5, 12, 0, tzinfo=UTC)


class FakeRepo:
    """In-memory stand-in for the refresh-token queries (the real ones are single atomic Mongo updates)."""

    def __init__(self):
        self.rows: dict[str, SimpleNamespace] = {}
        self.revoked_all: list = []
        self.revoked_families: list = []

    def add(self, token_hash, **kw):
        row = SimpleNamespace(
            token_hash=token_hash, user_id="u1", expires_at=NOW + timedelta(days=7),
            revoked_at=None, rotated_at=None, grace_uses=0,
            **{"family_id": None, "device_hash": None, "replaced_by": None, **kw},
        )
        self.rows[token_hash] = row
        return row

    async def refresh_token_by_hash(self, h):
        return self.rows.get(h)

    async def rotate_if_active(self, h, now):
        row = self.rows[h]
        if row.revoked_at is not None:
            return False
        row.revoked_at = row.rotated_at = now
        return True

    async def revoke_if_active(self, h, now):
        row = self.rows[h]
        if row.revoked_at is not None:
            return False
        row.revoked_at = now
        return True

    async def claim_grace_reuse(self, h, now, grace, max_reuses):
        row = self.rows[h]
        if grace <= 0 or row.rotated_at is None or row.rotated_at < now - timedelta(seconds=grace) or row.grace_uses >= max_reuses:
            return False
        row.grace_uses += 1
        return True

    async def revoke_all_for_user(self, user_id, now):
        self.revoked_all.append(user_id)

    async def revoke_family(self, user_id, family_id, now):
        self.revoked_families.append(family_id)
        for row in self.rows.values():
            if row.family_id == family_id and row.revoked_at is None:
                row.revoked_at = now

    async def link_successor(self, h, successor):
        self.rows[h].replaced_by = successor

    async def bind_device(self, h, device_hash):
        if self.rows[h].device_hash is None:
            self.rows[h].device_hash = device_hash

    async def user_by_id(self, user_id):
        return SimpleNamespace(id=user_id, is_active=True)


@pytest.fixture
def env(monkeypatch):
    repo = FakeRepo()
    monkeypatch.setattr(service, "repo", repo)
    monkeypatch.setattr(service, "hash_token", lambda raw: raw)
    issued = []

    async def fake_issue(user, ua, now, device_hash=None, family_id=None):
        issued.append(now)
        token = f"new{len(issued)}"
        repo.add(token, family_id=family_id, device_hash=device_hash)
        return SimpleNamespace(access_token="a", refresh_token=token)

    monkeypatch.setattr(service, "_issue_session", fake_issue)
    settings = SimpleNamespace(refresh_grace_seconds=20, refresh_grace_max_reuses=3)
    monkeypatch.setattr(service, "get_settings", lambda: settings)
    repo.add("t1")
    return repo, issued, settings


async def test_first_use_rotates_normally(env):
    repo, issued, _ = env
    session = await service.refresh("t1", None, NOW)
    assert session.refresh_token == "new1"
    assert repo.rows["t1"].rotated_at == NOW
    assert repo.revoked_all == []


async def test_replay_inside_grace_gets_a_session_and_keeps_other_sessions(env):
    repo, issued, _ = env
    await service.refresh("t1", None, NOW)
    session = await service.refresh("t1", None, NOW + timedelta(seconds=5))
    assert session.refresh_token == "new2"
    assert repo.revoked_all == []


async def test_replay_after_grace_revokes_every_session(env):
    repo, _, _ = env
    await service.refresh("t1", None, NOW)
    with pytest.raises(Unauthorised):
        await service.refresh("t1", None, NOW + timedelta(seconds=21))
    assert repo.revoked_all == ["u1"]


async def test_grace_reuse_is_limited(env):
    repo, _, _ = env
    await service.refresh("t1", None, NOW)
    for i in range(3):
        await service.refresh("t1", None, NOW + timedelta(seconds=1 + i))
    with pytest.raises(Unauthorised):
        await service.refresh("t1", None, NOW + timedelta(seconds=6))
    assert repo.revoked_all == ["u1"]


async def test_grace_can_be_turned_off(env):
    repo, _, settings = env
    settings.refresh_grace_seconds = 0
    await service.refresh("t1", None, NOW)
    with pytest.raises(Unauthorised):
        await service.refresh("t1", None, NOW + timedelta(seconds=1))
    assert repo.revoked_all == ["u1"]


async def test_logged_out_token_gets_no_grace(env):
    repo, _, _ = env
    repo.rows["t1"].revoked_at = NOW  # logout or force sign-out: revoked but never rotated
    with pytest.raises(Unauthorised):
        await service.refresh("t1", None, NOW + timedelta(seconds=1))
    assert repo.revoked_all == ["u1"]


async def test_expired_token_gets_no_grace(env):
    repo, _, _ = env
    repo.rows["t1"].expires_at = NOW - timedelta(seconds=1)
    with pytest.raises(Unauthorised):
        await service.refresh("t1", None, NOW)


async def test_unknown_token_is_refused(env):
    with pytest.raises(Unauthorised):
        await service.refresh("nope", None, NOW)


DEVICE_A = "a" * 24
DEVICE_B = "b" * 24


async def test_token_only_works_on_the_device_that_signed_in(env):
    repo, _, _ = env
    repo.add("d1", family_id="f1", device_hash=service.hash_device(DEVICE_A))
    repo.add("other", family_id="f2", device_hash=service.hash_device(DEVICE_A))
    with pytest.raises(Unauthorised):
        await service.refresh("d1", None, NOW, device_id=DEVICE_B)
    assert repo.revoked_families == ["f1"]  # that sign-in ends, the user's other sign-ins stay
    assert repo.revoked_all == []
    assert repo.rows["other"].revoked_at is None


async def test_bound_token_without_a_device_id_is_refused(env):
    repo, _, _ = env
    repo.add("d1", family_id="f1", device_hash=service.hash_device(DEVICE_A))
    with pytest.raises(Unauthorised):
        await service.refresh("d1", None, NOW)


async def test_same_device_refreshes_and_keeps_the_family(env):
    repo, _, _ = env
    repo.add("d1", family_id="f1", device_hash=service.hash_device(DEVICE_A))
    session = await service.refresh("d1", None, NOW, device_id=DEVICE_A)
    new = repo.rows[session.refresh_token]
    assert new.family_id == "f1"
    assert new.device_hash == service.hash_device(DEVICE_A)
    assert repo.rows["d1"].replaced_by == session.refresh_token


async def test_old_token_is_bound_the_first_time_a_device_id_is_sent(env):
    repo, _, _ = env
    session = await service.refresh("t1", None, NOW, device_id=DEVICE_A)
    assert repo.rows[session.refresh_token].device_hash == service.hash_device(DEVICE_A)


async def test_lost_reply_on_the_same_device_is_recovered_after_the_grace_window(env):
    repo, _, _ = env
    repo.add("d1", family_id="f1", device_hash=service.hash_device(DEVICE_A))
    lost = await service.refresh("d1", None, NOW, device_id=DEVICE_A)  # the reply never reached the phone
    later = NOW + timedelta(hours=6)
    session = await service.refresh("d1", None, later, device_id=DEVICE_A)
    assert repo.rows[lost.refresh_token].revoked_at == later  # the unused replacement is retired
    assert session.refresh_token != lost.refresh_token
    assert repo.revoked_all == [] and repo.revoked_families == []


async def test_replay_after_the_replacement_was_used_ends_only_that_sign_in(env):
    repo, _, _ = env
    repo.add("d1", family_id="f1", device_hash=service.hash_device(DEVICE_A))
    first = await service.refresh("d1", None, NOW, device_id=DEVICE_A)
    await service.refresh(first.refresh_token, None, NOW + timedelta(minutes=1), device_id=DEVICE_A)
    with pytest.raises(Unauthorised):
        await service.refresh("d1", None, NOW + timedelta(hours=1), device_id=DEVICE_A)
    assert repo.revoked_families == ["f1"]
    assert repo.revoked_all == []


def test_device_id_must_look_like_one():
    assert service.hash_device(None) is None
    assert service.hash_device("short") is None
    assert service.hash_device(DEVICE_A) is not None
    assert service.hash_device(DEVICE_A) != service.hash_device(DEVICE_B)
