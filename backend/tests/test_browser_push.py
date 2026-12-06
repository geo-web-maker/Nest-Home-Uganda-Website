"""Browser push now covers every app notification. NOT RUN when written: no database in the authoring session."""

import inspect

import pytest

from app.modules.mail import notify
from app.modules.push import diagnostics, dispatcher
from app.modules.push import router as push_router


class FakePool:
    def __init__(self, rows):
        self.rows, self.executed = rows, []

    async def fetch(self, *_args):
        return self.rows

    async def fetchval(self, *_args):
        return len(self.rows)

    async def execute(self, sql, *args):
        self.executed.append((sql, args))


def _settings(monkeypatch, **values):
    base = {"mail.push_enabled": True, "mail.push_vapid_public": "pub", "mail.push_vapid_private": "priv", "mail.push_subject": "mailto:a@b.c"}
    base.update(values)

    async def get_value(key):
        return base.get(key)

    monkeypatch.setattr(notify, "get_value", get_value)


def _row(i="1"):
    return {"id": i, "user_id": "u1", "endpoint": f"https://push.example/{i}", "p256dh": "k", "auth": "a"}


async def test_send_browser_push_is_empty_when_switched_off(monkeypatch):
    _settings(monkeypatch, **{"mail.push_enabled": False})
    assert await notify.send_browser_push(["u1"], "t", "b") == []


async def test_send_browser_push_reports_sent_and_removes_gone_endpoints(monkeypatch):
    _settings(monkeypatch)
    pool = FakePool([_row("1"), _row("2")])
    monkeypatch.setattr(notify.db, "get_pool", lambda: pool)
    answers = iter([None, 410])
    monkeypatch.setattr(notify, "_send_one", lambda *_a: next(answers))
    out = await notify.send_browser_push(["u1"], "Title", "Body", "/visits")
    assert [r["status"] for r in out] == ["sent", "failed"]
    assert any("DELETE FROM web_push_subscription" in sql for sql, _ in pool.executed)


async def test_send_browser_push_never_raises(monkeypatch):
    _settings(monkeypatch)

    def boom():
        raise RuntimeError("no pool")

    monkeypatch.setattr(notify.db, "get_pool", boom)
    assert await notify.send_browser_push(["u1"], "t", "b") == []


async def test_dispatch_sends_to_browsers_for_any_category(monkeypatch):
    calls = []

    async def fake_browser(user_ids, title, body, url="/", tag="x"):
        calls.append((user_ids, title, url, tag))
        return [{"user_id": "u1", "device_id": "browser", "status": "sent", "error": None}]

    class Row:
        def __init__(self, **kw):
            self.__dict__.update(kw)

        async def insert(self):
            return None

    class NoDevices:
        @staticmethod
        def find(*_a, **_k):
            class Q:
                async def to_list(self):
                    return []

            return Q()

    async def critical(_c, v):
        return v

    monkeypatch.setattr(notify, "send_browser_push", fake_browser)
    monkeypatch.setattr(dispatcher, "CareInboxNotification", Row)
    monkeypatch.setattr(dispatcher, "Device", type("D", (), {"find": NoDevices.find, "user_id": 1, "revoked_at": None}))
    monkeypatch.setattr(dispatcher, "resolve_critical", critical)
    out = await dispatcher.dispatch(["u1"], "visit", "New visit", "Added.", {"deep_link": "/visits"})
    assert calls == [(["u1"], "New visit", "/visits", "nest-visit")]
    assert out[0]["device_id"] == "browser"


def test_mail_notify_no_longer_sends_browser_push_itself():
    """The dispatcher does it; sending here too would show every mail notification twice."""
    assert "_send_one(" not in inspect.getsource(notify._notify)


async def test_browser_check_explains_each_setup_gap(monkeypatch):
    async def status(_uid):
        return {"enabled": False, "has_public_key": False, "has_private_key": False, "has_contact": False, "subscriptions": 0}

    monkeypatch.setattr(notify, "browser_status", status)
    (check,) = await diagnostics.check_browser("u1")
    assert check.status == diagnostics.FAIL and "Mail settings" in check.detail

    async def keyless(_uid):
        return {"enabled": True, "has_public_key": True, "has_private_key": False, "has_contact": True, "subscriptions": 0}

    monkeypatch.setattr(notify, "browser_status", keyless)
    (check,) = await diagnostics.check_browser("u1")
    assert check.status == diagnostics.FAIL and "private key" in check.detail

    async def ready(_uid):
        return {"enabled": True, "has_public_key": True, "has_private_key": True, "has_contact": True, "subscriptions": 2}

    monkeypatch.setattr(notify, "browser_status", ready)
    (check,) = await diagnostics.check_browser("u1")
    assert check.status == diagnostics.PASS and "2 browser" in check.detail


async def test_browser_test_sends_only_to_the_caller(monkeypatch):
    seen = []

    async def fake(user_ids, *_a, **_k):
        seen.append(user_ids)
        return []

    monkeypatch.setattr(notify, "send_browser_push", fake)
    out = await diagnostics.send_browser_test("me")
    assert seen == [["me"]] and out["note"]


def test_browser_test_route_needs_the_diagnostics_scope_and_totp():
    route = next(r for r in push_router.router.routes if r.path.endswith("/browser-test"))
    assert "POST" in route.methods
    assert "assert_totp_session" in inspect.getsource(push_router._guard)
    scopes = [getattr(d.call, "required_scopes", ()) for d in route.dependant.dependencies]
    assert ("push:diagnostics",) in scopes
