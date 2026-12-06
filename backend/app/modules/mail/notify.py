"""Browser Web Push for the admin PWA (all app notifications, not only mail). Never raises."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from app.modules.mail import db
from app.modules.mail.settings_service import get_value

log = logging.getLogger("app.mail.notify")
_MAX_FAILURES = 5
ADMIN_MAIL_PUSH_URL = "/mail"


def mail_deep_link(mailbox_id: Any = None, message_id: Any = None) -> str:
    """In-app path that opens the exact mailbox (and message) a push is about. Falls back to the mail screen."""
    from urllib.parse import urlencode

    query = {}
    if mailbox_id:
        query["mailbox"] = str(mailbox_id)
    if message_id:
        query["message"] = str(message_id)
    return f"{ADMIN_MAIL_PUSH_URL}?{urlencode(query)}" if query else ADMIN_MAIL_PUSH_URL


async def _message_links(mailbox_ids: list[str], message_id: str | None) -> dict[str, str]:
    """Maps mailbox id -> mailbox_message id for the delivered copy of this message."""
    if not message_id:
        return {}
    rows = await db.get_pool().fetch(
        "SELECT mailbox_id, id FROM mailbox_message WHERE message_id=$1 AND mailbox_id=ANY($2::uuid[])",
        message_id,
        mailbox_ids,
    )
    return {str(r["mailbox_id"]): str(r["id"]) for r in rows}
_background: set[asyncio.Task[Any]] = set()


async def public_key() -> str | None:
    if not bool(await get_value("mail.push_enabled")):
        return None
    key = str(await get_value("mail.push_vapid_public") or "").strip()
    return key or None


async def save_subscription(user_id: str, sub: dict[str, Any], user_agent: str | None) -> None:
    keys = sub.get("keys") or {}
    await db.get_pool().execute(
        "INSERT INTO web_push_subscription(user_id,endpoint,p256dh,auth,user_agent) VALUES($1,$2,$3,$4,$5) "
        "ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,"
        "auth=EXCLUDED.auth,user_agent=EXCLUDED.user_agent,failure_count=0",
        user_id, sub["endpoint"], keys["p256dh"], keys["auth"], (user_agent or "")[:300] or None,
    )


async def remove_subscription(user_id: str, endpoint: str) -> None:
    await db.get_pool().execute(
        "DELETE FROM web_push_subscription WHERE user_id=$1 AND endpoint=$2", user_id, endpoint
    )


def _send_one(row: dict[str, Any], payload: str, private_key: str, subject: str) -> int | None:
    """Returns None on success, else the HTTP status (0 when the request itself failed)."""
    from pywebpush import WebPushException, webpush

    try:
        webpush(
            subscription_info={"endpoint": row["endpoint"], "keys": {"p256dh": row["p256dh"], "auth": row["auth"]}},
            data=payload,
            vapid_private_key=private_key,
            vapid_claims={"sub": subject},
            ttl=3600,
            timeout=10,
        )
        return None
    except WebPushException as exc:
        return int(getattr(getattr(exc, "response", None), "status_code", 0) or 0)
    except Exception:
        return 0


async def _notify_devices(
    mailbox_ids: list[str],
    exclude_user_id: str | None,
    sender: str,
    subject: str,
    message_id: str | None = None,
) -> None:
    """Push to the Android apps (Firebase). Independent of the browser web-push settings below."""
    from app.modules.push.events import notify_staff

    rows = await db.get_pool().fetch(
        "SELECT DISTINCT mailbox_id, user_id FROM mailbox_member WHERE mailbox_id=ANY($1::uuid[])", mailbox_ids
    )
    links = await _message_links(mailbox_ids, message_id)
    preview = bool(await get_value("mail.push_show_preview"))
    skip = str(exclude_user_id or "")
    notified: set[str] = set()  # a person in several mailboxes gets one push, for the first one
    for mailbox_id in mailbox_ids:
        user_ids = [
            str(r["user_id"])
            for r in rows
            if str(r["mailbox_id"]) == mailbox_id and str(r["user_id"]) != skip and str(r["user_id"]) not in notified
        ]
        if not user_ids:
            continue
        notified.update(user_ids)
        notify_staff(
            user_ids,
            "mail",
            (sender or "New mail") if preview else "New mail",
            ((subject or "(no subject)")[:120]) if preview else "You have a new message.",
            {"kind": "mail", "deep_link": mail_deep_link(mailbox_id, links.get(mailbox_id))},
        )


async def _notify(
    mailbox_ids: list[str],
    exclude_user_id: str | None,
    sender: str,
    subject: str,
    message_id: str | None = None,
) -> None:
    if not mailbox_ids:
        return
    try:
        await _notify_devices(mailbox_ids, exclude_user_id, sender, subject, message_id)
    except Exception:
        log.warning("mail device push failed", exc_info=True)


async def browser_status(user_id: str) -> dict[str, Any]:
    """Whether browser push is set up, and how many browsers this person has subscribed."""
    enabled = bool(await get_value("mail.push_enabled"))
    public = str(await get_value("mail.push_vapid_public") or "").strip()
    private = str(await get_value("mail.push_vapid_private") or "").strip()
    subject = str(await get_value("mail.push_subject") or "").strip()
    count = await db.get_pool().fetchval(
        "SELECT count(*) FROM web_push_subscription WHERE user_id=$1 AND failure_count < $2", user_id, _MAX_FAILURES
    )
    return {
        "enabled": enabled,
        "has_public_key": bool(public),
        "has_private_key": bool(private),
        "has_contact": bool(subject),
        "subscriptions": int(count or 0),
    }


async def send_browser_push(
    user_ids: list[str], title: str, body: str, url: str = "/", tag: str = "nest-app"
) -> list[dict[str, Any]]:
    """Browser push to every subscribed browser of these people. One result per browser. Never raises."""
    try:
        if not user_ids or not bool(await get_value("mail.push_enabled")):
            return []
        private_key = str(await get_value("mail.push_vapid_private") or "").strip()
        if not private_key or not await public_key():
            return []
        contact = str(await get_value("mail.push_subject") or "").strip() or "mailto:admin@example.com"
        pool = db.get_pool()
        rows = await pool.fetch(
            "SELECT id,user_id,endpoint,p256dh,auth FROM web_push_subscription "
            "WHERE user_id=ANY($1::text[]) AND failure_count < $2",
            [str(u) for u in user_ids], _MAX_FAILURES,
        )
        payload = json.dumps({"title": title[:120], "body": body[:300], "url": url, "tag": tag})
        results: list[dict[str, Any]] = []
        for row in rows:
            status = await asyncio.to_thread(_send_one, dict(row), payload, private_key, contact)
            if status is None:
                await pool.execute(
                    "UPDATE web_push_subscription SET last_success_at=now(),failure_count=0 WHERE id=$1", row["id"]
                )
            elif status in (404, 410):
                await pool.execute("DELETE FROM web_push_subscription WHERE id=$1", row["id"])
            else:
                await pool.execute(
                    "UPDATE web_push_subscription SET failure_count=failure_count+1 WHERE id=$1", row["id"]
                )
            results.append(
                {"user_id": str(row["user_id"]), "device_id": "browser", "status": "sent" if status is None else "failed",
                 "error": None if status is None else f"http_{status}"}
            )
        return results
    except Exception:
        log.warning("browser push failed", exc_info=True)
        return []


def notify_new_mail(
    mailbox_ids: list[Any],
    *,
    sender: str = "",
    subject: str = "",
    exclude_user_id: str | None = None,
    message_id: Any = None,
) -> None:
    """Fire and forget; call after the delivery transaction has committed."""
    ids = [str(item) for item in dict.fromkeys(mailbox_ids)]
    if not ids:
        return

    async def run() -> None:
        try:
            await _notify(ids, exclude_user_id, sender, subject, str(message_id) if message_id else None)
        except Exception:
            log.warning("mail push notification failed", exc_info=True)

    try:
        task = asyncio.get_running_loop().create_task(run())
    except RuntimeError:
        return
    _background.add(task)
    task.add_done_callback(_background.discard)
