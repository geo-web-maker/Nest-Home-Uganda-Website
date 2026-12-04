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

    def add(self, token_hash, **kw):
        row = SimpleNamespace(
            token_hash=token_hash, user_id="u1", expires_at=NOW + timedelta(days=7),
            revoked_at=None, rotated_at=None, grace_uses=0, **kw,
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

    async def user_by_id(self, user_id):
        return SimpleNamespace(id=user_id, is_active=True)


@pytest.fixture
def env(monkeypatch):
    repo = FakeRepo()
    monkeypatch.setattr(service, "repo", repo)
    monkeypatch.setattr(service, "hash_token", lambda raw: raw)
    issued = []

    async def fake_issue(user, ua, now):
        issued.append(now)
        return SimpleNamespace(access_token="a", refresh_token=f"new{len(issued)}")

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
