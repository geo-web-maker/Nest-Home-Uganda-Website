import asyncio
import re
from datetime import UTC, datetime

import httpx
from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.deps import Principal, ReachContext, get_care_actor, require_scopes
from app.core.totp_guard import require_totp_session
from app.core.photo_store import (
    signed_delivery_url,
    temporary_stream_signature,
    verify_temporary_stream_signature,
)
from app.modules.audit.models import AuditLog
from app.modules.care_clients.models import CareClient
from app.modules.care_ops.dispatch import notify_sos
from app.modules.care_ops.backup_health import build_backup_health
from app.modules.app_releases import github_builds
from app.modules.care_ops.models import (
    CareAlert,
    CareConsent,
    CareDataRequest,
    CareTimesheet,
    SOSCase,
    SOSEvent,
)
from app.modules.care_ops.roster import recipient_numbers, scheduled_numbers
from app.modules.care_retention.retention import (
    purge_notes_for_data_request,
    purge_photo_for_data_request,
)
from app.modules.nurses.models import Device
from app.modules.places.models import CarePlace, PlaceStay
from app.modules.settings.care_service import care_values
from app.modules.settings.rules import resolve_sos_enabled
from app.modules.visits.models import Visit, VisitEvent, VisitNote, VisitPhoto

router = APIRouter(prefix="/admin/care", tags=["care-operations"])


class NoteBody(BaseModel):
    note: str = Field(min_length=3, max_length=500)


class ClientConsentBody(BaseModel):
    type: str = Field(pattern="^(privacy_notice|contact)$")
    version: str = Field(min_length=1, max_length=80)


class ExplainBody(BaseModel):
    explanations: dict[str, str]


class AdjustmentBody(BaseModel):
    minutes: int = Field(ge=-10080, le=10080)
    reason: str = Field(min_length=3, max_length=500)


class SOSBody(BaseModel):
    id: str = Field(min_length=8, max_length=160)
    visit_id: str | None = None
    test: bool = False


class SOSOutcomeBody(BaseModel):
    outcome: str = Field(pattern="^(safe|referred|closed_no_contact)$")
    notes: str = Field(min_length=3, max_length=1000)


class SOSDrillBody(BaseModel):
    outcome: str = Field(pattern="^(passed|failed|blocked)$")
    notes: str = Field(min_length=3, max_length=1000)


class BackupTestBody(BaseModel):
    confirm: bool
    force: bool = True


_backup_run_lock = asyncio.Lock()


async def audit(actor, action, kind, item_id, before=None, after=None):
    actor_id = getattr(actor, "user_id", None)
    await AuditLog(
        user_id=PydanticObjectId(actor_id) if actor_id and PydanticObjectId.is_valid(actor_id) else None,
        scope=",".join(getattr(actor, "authorised_by", ()) or ()),
        action=action, item_type=kind, item_id=item_id, before=before, after=after,
    ).insert()


async def _visit_in_reach(visit: Visit | None, ctx: ReachContext) -> bool:
    if visit is None:
        return False
    if ctx.is_superadmin or ctx.reach == "all":
        return True
    if ctx.reach == "own":
        return visit.nurse_id == ctx.user_id
    return visit.nurse_id in ctx.team_nurse_ids or visit.supervisor_id == ctx.user_id


async def _alert_in_reach(alert: CareAlert, ctx: ReachContext) -> bool:
    if ctx.is_superadmin or ctx.reach == "all":
        return True
    if alert.nurse_id:
        if ctx.reach == "own" and alert.nurse_id == ctx.user_id:
            return True
        if ctx.reach == "team" and alert.nurse_id in ctx.team_nurse_ids:
            return True
    if alert.supervisor_id == ctx.user_id:
        return True
    if alert.visit_id:
        return await _visit_in_reach(await Visit.find_one(Visit.id == alert.visit_id), ctx)
    return False


async def _timesheet_in_reach(sheet: CareTimesheet, ctx: ReachContext) -> bool:
    if ctx.is_superadmin or ctx.reach == "all":
        return True
    if ctx.reach == "own":
        return sheet.nurse_id == ctx.user_id
    return sheet.nurse_id in ctx.team_nurse_ids


@router.get("/dashboard")
async def care_dashboard(
    _: Principal = Depends(require_scopes("dashboard:view")),
    ctx: ReachContext = Depends(get_care_actor),
):
    visits = await Visit.find().to_list()
    visits = [v for v in visits if await _visit_in_reach(v, ctx)]
    alerts = await CareAlert.find(CareAlert.status == "open").to_list()
    alerts = [a for a in alerts if await _alert_in_reach(a, ctx)]
    now = datetime.now(UTC)
    values = await care_values()
    settings = get_settings()
    schedule = values.get("sos.on_call_roster", {})
    scheduled = scheduled_numbers(schedule, now=now, timezone_name=settings.tz)
    actual_recipients = recipient_numbers(values, now=now, timezone_name=settings.tz)
    return {
        "visit_counts": {
            status: sum(v.status == status for v in visits)
            for status in ("scheduled", "in_progress", "completed", "cancelled", "missed")
        },
        "open_alerts": len(alerts),
        "critical_alerts": sum(a.severity == "critical" for a in alerts),
        "on_call_now": len(actual_recipients),
        "on_call_schedule_enabled": bool(
            isinstance(schedule, dict)
            and schedule.get("enabled") is True
            and schedule.get("approved") is True
        ),
        "on_call_schedule_matches": len(scheduled),
        "on_call_schedule_gap": bool(
            isinstance(schedule, dict)
            and schedule.get("enabled") is True
            and schedule.get("approved") is True
            and not scheduled
        ),
        "as_of": now,
    }


@router.get("/last-seen")
async def last_seen_positions(
    _: Principal = Depends(require_scopes("visits:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    """Latest accepted coordinate-bearing visit event per nurse within caller reach."""
    events = await VisitEvent.find().sort("-received_at").to_list()
    visits_by_id = {row.id: row for row in await Visit.find().to_list()}
    seen: set[str] = set()
    items = []
    for event in events:
        if event.nurse_id in seen or event.result != "accepted":
            continue
        if event.lat is None or event.lng is None:
            continue
        if not (-90 <= event.lat <= 90 and -180 <= event.lng <= 180):
            continue
        visit = visits_by_id.get(event.visit_id)
        if not await _visit_in_reach(visit, ctx):
            continue
        seen.add(event.nurse_id)
        items.append(
            {
                "nurse_id": event.nurse_id,
                "visit_id": event.visit_id,
                "captured_at": event.received_at,
                "device_time": event.device_time,
                "lat": event.lat,
                "lng": event.lng,
                "accuracy_m": event.accuracy_m,
                "verification": event.verification,
                "event_type": event.type,
            }
        )
    return {"items": items, "total": len(items), "as_of": datetime.now(UTC)}


def _safe_log_error(value: object) -> str | None:
    if not isinstance(value, str) or not value.strip():
        return None
    message = " ".join(value.split())[:240]
    message = re.sub(
        r"(?i)(api[_ -]?key|authorization|token)\s*[:=]?\s*\S+", r"\1=[redacted]", message
    )
    message = re.sub(
        r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", "[redacted email]", message, flags=re.I
    )
    message = re.sub(r"\+?\d[\d ()-]{7,}\d", "[redacted number]", message)
    return message


@router.get("/notifications")
async def notification_log(_: Principal = Depends(require_scopes("carecfg:read"))):
    """Safe delivery-attempt log. Message bodies and provider secrets are never returned."""
    from app.modules.notifications.models import SmsLog

    rows = await SmsLog.find().sort("-at").limit(100).to_list()
    return {
        "items": [
            {
                "id": str(row.id),
                "at": row.at,
                "provider": row.provider,
                "audience": row.audience,
                "template": row.template,
                "to_hint": row.to_hint,
                "status": row.status,
                "error": _safe_log_error(row.error),
                "cost": row.cost,
                "related_type": row.related_type,
                "related_id": row.related_id,
            }
            for row in rows
        ]
    }


@router.get("/sms/settings")
async def sms_settings_snapshot(_: Principal = Depends(require_scopes("carecfg:read"))):
    """Return an allow-list only; never expose API keys or arbitrary environment values."""
    from app.modules.notifications.config import load_config

    runtime = get_settings()
    config = await load_config(runtime)
    values = await care_values()
    return {
        "provider": runtime.sms_provider,
        "sender_id": config.sender_id,
        "message_category": config.category,
        "staff_enabled": config.staff_enabled,
        "visitor_enabled": config.visitor_enabled,
        "visitor_text": config.visitor_text,
        "daily_limit": config.daily_limit,
        "monthly_cap": int(values.get("sms.monthly_cap", 0)),
        "test_number": str(values.get("sms.test_number", "")),
        "test_message_only": True,
        "delivery_receipts_supported": False,
    }


@router.post("/sms/balance")
async def sms_provider_balance(principal: Principal = Depends(require_scopes("carecfg:write"))):
    """Explicit, user-triggered balance lookup; unavailable for the console provider."""
    runtime = get_settings()
    if runtime.sms_provider != "mambosms":
        raise HTTPException(
            409, detail="Provider balance is unavailable while the console provider is configured"
        )
    from app.modules.notifications.providers import get_sms_provider

    try:
        balance = await get_sms_provider(runtime).balance()
    except Exception as exc:
        await audit(
            principal,
            "care.sms.balance_failed",
            "sms_provider",
            None,
            None,
            {"error": type(exc).__name__},
        )
        raise HTTPException(502, detail="Provider balance could not be retrieved") from None
    await audit(
        principal,
        "care.sms.balance_checked",
        "sms_provider",
        None,
        None,
        {"balance_returned": True},
    )
    return {"provider": runtime.sms_provider, "balance": balance, "provider_reported": True}


@router.post("/devices", status_code=201)
async def register_admin_device(
    body: dict, principal: Principal = Depends(require_scopes("alerts:write"))
):
    device_id = str(body.get("device_id", ""))
    platform = str(body.get("platform", "android"))
    push_token = body.get("push_token")
    if (
        len(device_id) < 8
        or platform not in {"android", "ios", "web"}
        or not isinstance(push_token, str)
        or not push_token
    ):
        raise HTTPException(422, detail="Valid device id, platform, and push token are required")
    device = await Device.find_one(Device.device_id == device_id)
    if device and device.revoked_at:
        raise HTTPException(401, detail="device_revoked")
    if device is None:
        device = Device(
            device_id=device_id,
            user_id=principal.user_id,
            platform=platform,
            push_token=push_token,
            push_token_updated_at=datetime.now(UTC),
            app="admin",
        )
        await device.insert()
    else:
        device.user_id = principal.user_id
        device.platform = platform
        device.push_token = push_token
        device.app = "admin"
        device.push_token_updated_at = datetime.now(UTC)
        await device.save()
    await audit(
        principal,
        "care.device.register",
        "device",
        device_id,
        None,
        {"platform": platform, "push_token_registered": True},
    )
    return {"registered": True, "device_id": device_id}


@router.get("/photos")
async def list_photos(
    principal: Principal = Depends(require_scopes("photos:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    rows = await VisitPhoto.find().sort("-created_at").to_list()
    visits = {v.id: v for v in await Visit.find().to_list()}

    def allowed(photo):
        visit = visits.get(photo.visit_id)
        return (
            photo.status not in {"hidden", "expired"}
            and visit is not None
            and (
                ctx.is_superadmin
                or ctx.reach == "all"
                or (ctx.reach == "own" and visit.nurse_id == ctx.user_id)
                or (
                    ctx.reach == "team"
                    and (visit.nurse_id in ctx.team_nurse_ids or visit.supervisor_id == ctx.user_id)
                )
            )
        )

    items = [
        {
            "id": x.id,
            "visit_id": x.visit_id,
            "nurse_id": x.nurse_id,
            "photo_type": x.photo_type,
            "status": x.status,
            "created_at": x.created_at,
            # Short-lived thumbnail capability; no permanent provider URL leaves the server.
            "thumbnail_path": _signed_photo_path(
                principal.user_id, x.visit_id, x.id, "thumbnail"
            ),
        }
        for x in rows
        if allowed(x)
    ]
    await audit(
        principal,
        "care.photo.list.view.all",
        "visit_photo",
        None,
        None,
        {"visible_photo_count": len(items)},
    )
    return {"items": items}


@router.get("/visits/{visit_id}/photos")
async def visit_photos(
    visit_id: str,
    principal: Principal = Depends(require_scopes("photos:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    visit = await Visit.find_one(Visit.id == visit_id)
    if not await _visit_in_reach(visit, ctx):
        raise HTTPException(status_code=404, detail="Visit not found")
    photos = await VisitPhoto.find(VisitPhoto.visit_id == visit_id).sort("-created_at").to_list()
    items = []
    for photo in photos:
        if photo.status in {"hidden", "expired"}:
            continue
        items.append(
            {
                "id": photo.id,
                "visit_id": photo.visit_id,
                "status": photo.status,
                "created_at": photo.created_at,
                "thumbnail_path": _signed_photo_path(
                    principal.user_id, visit_id, photo.id, "thumbnail"
                ),
                "original_path": _signed_photo_path(
                    principal.user_id, visit_id, photo.id, "original"
                ),
            }
        )
    await audit(
        principal,
        "care.photo.list.view",
        "visit",
        visit_id,
        None,
        {"visible_photo_count": len(items)},
    )
    return {"items": items}


def _signed_photo_path(actor_id: str, visit_id: str, photo_id: str, variant: str) -> dict:
    from urllib.parse import urlencode

    settings = get_settings()
    expires = int(datetime.now(UTC).timestamp()) + 180
    signature = temporary_stream_signature(
        settings,
        actor_id=actor_id,
        visit_id=visit_id,
        photo_id=photo_id,
        variant=variant,
        expires=expires,
    )
    query = urlencode(
        {"actor_id": actor_id, "expires": expires, "signature": signature, "variant": variant}
    )
    return {
        "path": f"/api/v1/admin/care/visits/{visit_id}/photos/{photo_id}/stream?{query}",
        "expires_at": expires,
    }


@router.get("/visits/{visit_id}/photos/{photo_id}/stream")
async def stream_visit_photo(
    visit_id: str,
    photo_id: str,
    actor_id: str,
    expires: int,
    signature: str,
    variant: str = Query("original", pattern="^(thumbnail|original)$"),
):
    # Short-lived proxy. Every actual delivery is audited and hidden photos fail closed.
    settings = get_settings()
    now = int(datetime.now(UTC).timestamp())
    if not verify_temporary_stream_signature(
        settings,
        actor_id=actor_id,
        visit_id=visit_id,
        photo_id=photo_id,
        variant=variant,
        expires=expires,
        signature=signature,
        now=now,
    ):
        raise HTTPException(status_code=403, detail="Photo link is invalid or expired")
    photo = await VisitPhoto.find_one(VisitPhoto.id == photo_id, VisitPhoto.visit_id == visit_id)
    visit = await Visit.find_one(Visit.id == visit_id)
    if not photo or not visit or photo.status in {"hidden", "expired"}:
        raise HTTPException(status_code=404, detail="Photo not found")
    if photo.delivery_type not in {"upload", "private"}:
        raise HTTPException(status_code=404, detail="Photo not found")
    try:
        url = signed_delivery_url(
            settings,
            photo.cloudinary_public_id,
            delivery_type=photo.delivery_type,
            thumbnail=variant == "thumbnail",
        )
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
            response = await client.get(url)
        if response.status_code != 200:
            raise HTTPException(
                status_code=502, detail="Photo provider could not deliver this image"
            )
        media_type = response.headers.get("content-type", "").split(";", 1)[0].lower()
        if (
            media_type not in {"image/jpeg", "image/png", "image/webp"}
            or len(response.content) > 20_000_000
        ):
            raise HTTPException(
                status_code=502, detail="Photo provider returned an unsupported image"
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Photo provider request failed") from exc
    await AuditLog(
        action="care.photo.view",
        item_type="visit_photo",
        item_id=photo_id,
        after={
            "actor_id": actor_id,
            "visit_id": visit_id,
            "variant": variant,
            "expires_at": expires,
        },
    ).insert()
    return Response(
        content=response.content,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/alerts")
async def alerts(
    status: str = "open",
    _: Principal = Depends(require_scopes("alerts:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    rows = await CareAlert.find(CareAlert.status == status).sort("-raised_at").to_list()
    visits = {v.id: v for v in await Visit.find().to_list()}

    def in_reach(a):
        v = visits.get(a.visit_id or "")
        return (
            ctx.is_superadmin
            or ctx.reach == "all"
            or (
                a.nurse_id == ctx.user_id
                if ctx.reach == "own"
                else a.nurse_id in ctx.team_nurse_ids or (v and v.supervisor_id == ctx.user_id)
            )
        )

    return {"items": [a for a in rows if in_reach(a)]}


@router.post("/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(
    alert_id: str,
    principal: Principal = Depends(require_scopes("alerts:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    row = await CareAlert.find_one(CareAlert.id == alert_id)
    if not row or not await _alert_in_reach(row, ctx):
        raise HTTPException(404, detail="Alert not found")
    row.status = "acknowledged"
    row.acknowledged_at = datetime.now(UTC)
    row.acknowledged_by = principal.user_id
    row.history.append(
        {"action": "acknowledged", "by": principal.user_id, "at": row.acknowledged_at.isoformat()}
    )
    await row.save()
    await audit(
        principal, "care.alert.acknowledge", "care_alert", alert_id, None, {"status": row.status}
    )
    return row


@router.post("/alerts/{alert_id}/resolve")
async def resolve_alert(
    alert_id: str,
    body: NoteBody,
    principal: Principal = Depends(require_scopes("alerts:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    row = await CareAlert.find_one(CareAlert.id == alert_id)
    if not row or not await _alert_in_reach(row, ctx):
        raise HTTPException(404, detail="Alert not found")
    row.status = "resolved"
    row.resolved_at = datetime.now(UTC)
    row.resolved_by = principal.user_id
    row.history.append(
        {
            "action": "resolved",
            "by": principal.user_id,
            "at": row.resolved_at.isoformat(),
            "note": body.note,
        }
    )
    await row.save()
    await audit(
        principal,
        "care.alert.resolve",
        "care_alert",
        alert_id,
        None,
        {"status": row.status, "note": body.note},
    )
    return row


@router.get("/timesheets")
async def timesheets(
    _: Principal = Depends(require_scopes("timesheets:read")),
    ctx: ReachContext = Depends(get_care_actor),
    nurse_id: str | None = None,
    status: str | None = None,
):
    rows = await CareTimesheet.find().to_list()
    rows = [
        x
        for x in rows
        if await _timesheet_in_reach(x, ctx)
        and (not nurse_id or x.nurse_id == nurse_id)
        and (not status or x.status == status)
    ]
    return {"items": rows}


@router.post("/timesheets/{sheet_id}/submit")
async def submit_timesheet(
    sheet_id: str,
    body: ExplainBody,
    principal: Principal = Depends(require_scopes("timesheets:write")),
):
    row = await CareTimesheet.find_one(
        CareTimesheet.id == sheet_id, CareTimesheet.nurse_id == principal.user_id
    )
    if not row:
        raise HTTPException(404, detail="Timesheet not found")
    if row.status not in {"draft", "sent_back"}:
        raise HTTPException(409, detail="Timesheet cannot be submitted in its current state")
    missing = set(row.issue_ids) - {k for k, v in body.explanations.items() if v.strip()}
    if missing:
        raise HTTPException(
            422, detail={"code": "issues_need_explanation", "issue_ids": sorted(missing)}
        )
    row.explained_issues = body.explanations
    row.status = "submitted"
    row.submitted_at = datetime.now(UTC)
    await row.save()
    await audit(
        principal, "care.timesheet.submit", "care_timesheet", sheet_id, None, {"status": row.status}
    )
    return row


@router.post("/timesheets/{sheet_id}/approve")
async def approve_timesheet(
    sheet_id: str,
    principal: Principal = Depends(require_scopes("timesheets:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    row = await CareTimesheet.find_one(CareTimesheet.id == sheet_id)
    if not row or not await _timesheet_in_reach(row, ctx):
        raise HTTPException(404, detail="Timesheet not found")
    if row.status != "submitted":
        raise HTTPException(409, detail="Only submitted timesheets can be approved")
    row.status = "approved"
    row.approved_at = datetime.now(UTC)
    row.approved_by = principal.user_id
    await row.save()
    await audit(
        principal,
        "care.timesheet.approve",
        "care_timesheet",
        sheet_id,
        None,
        {"status": row.status},
    )
    if row.nurse_id != principal.user_id:
        from app.modules.push.events import notify_staff

        notify_staff(
            [row.nurse_id], "timesheet", "Timesheet approved",
            f"Your timesheet for {row.period_start} to {row.period_end} was approved.",
            {"kind": "timesheet_approved", "deep_link": "/timesheets"},
        )
    return row


@router.post("/timesheets/{sheet_id}/send-back")
async def send_back_timesheet(
    sheet_id: str,
    body: NoteBody,
    principal: Principal = Depends(require_scopes("timesheets:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    row = await CareTimesheet.find_one(CareTimesheet.id == sheet_id)
    if not row or not await _timesheet_in_reach(row, ctx):
        raise HTTPException(404, detail="Timesheet not found")
    if row.status != "submitted":
        raise HTTPException(409, detail="Only submitted timesheets can be sent back")
    row.status = "sent_back"
    row.sent_back_reason = body.note
    await row.save()
    await audit(
        principal,
        "care.timesheet.send_back",
        "care_timesheet",
        sheet_id,
        None,
        {"reason": body.note},
    )
    from app.modules.push.events import notify_staff

    notify_staff(
        [row.nurse_id], "timesheet", "Timesheet needs changes",
        "Your supervisor sent a timesheet back. Open it to see why.",
        {"kind": "timesheet_sent_back", "deep_link": "/timesheets"},
    )
    return row


@router.post("/timesheets/{sheet_id}/adjust")
async def adjust_timesheet(
    sheet_id: str,
    body: AdjustmentBody,
    principal: Principal = Depends(require_scopes("timesheets:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    row = await CareTimesheet.find_one(CareTimesheet.id == sheet_id)
    if not row or not await _timesheet_in_reach(row, ctx):
        raise HTTPException(404, detail="Timesheet not found")
    if row.status == "approved":
        raise HTTPException(409, detail="Approved timesheets are locked")
    row.adjustments.append(
        {
            "minutes": body.minutes,
            "reason": body.reason,
            "by": principal.user_id,
            "at": datetime.now(UTC).isoformat(),
        }
    )
    row.total_minutes = max(0, row.total_minutes + body.minutes)
    await row.save()
    await audit(
        principal,
        "care.timesheet.adjust",
        "care_timesheet",
        sheet_id,
        None,
        {"minutes": body.minutes, "reason": body.reason},
    )
    return row


@router.get("/timesheets/{sheet_id}/export")
async def export_timesheet(
    sheet_id: str,
    principal: Principal = Depends(require_scopes("timesheets:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    row = await CareTimesheet.find_one(CareTimesheet.id == sheet_id)
    if not row or not await _timesheet_in_reach(row, ctx):
        raise HTTPException(404, detail="Timesheet not found")
    if row.status != "approved":
        raise HTTPException(409, detail="Only approved timesheets may be exported")
    await audit(
        principal, "care.timesheet.export", "care_timesheet", sheet_id, None, {"status": "approved"}
    )
    return {
        "id": row.id,
        "nurse_id": row.nurse_id,
        "period_start": row.period_start,
        "period_end": row.period_end,
        "completed_visits": row.completed_visits,
        "total_minutes": row.total_minutes,
        "status": row.status,
    }


@router.post("/photos/{photo_id}/hide")
async def hide_photo(
    photo_id: str,
    body: NoteBody,
    principal: Principal = Depends(require_scopes("photos:hide")),
    ctx: ReachContext = Depends(get_care_actor),
):
    photo = await VisitPhoto.find_one(VisitPhoto.id == photo_id)
    visit = await Visit.find_one(Visit.id == photo.visit_id) if photo else None
    if not photo or not await _visit_in_reach(visit, ctx):
        raise HTTPException(404, detail="Photo not found")
    before = {"status": photo.status}
    photo.status = "hidden"
    photo.hidden_at = datetime.now(UTC)
    photo.hidden_by = principal.user_id
    photo.hidden_reason = body.note
    await photo.save()
    await audit(
        principal,
        "care.photo.hide",
        "visit_photo",
        photo_id,
        before,
        {"status": "hidden", "reason": body.note},
    )
    return {"id": photo_id, "status": "hidden"}


@router.post("/sos/test-sms")
async def test_sos_sms(principal: Principal = Depends(require_scopes("carecfg:write"))):
    from app.modules.care_ops.dispatch import send_test_sos_sms

    sent = await send_test_sos_sms()
    await audit(principal, "care.sos.test_sms", "sms_test", None, None, {"sent": sent})
    if not sent:
        raise HTTPException(
            422, detail="A valid sms.test_number and enabled staff SMS provider are required"
        )
    return {"sent": True, "test": True}


@router.post("/sos", status_code=201)
async def create_sos(body: SOSBody, principal: Principal = Depends(require_scopes("sos:send"))):
    settings = get_settings()
    values = await care_values()
    sos_enabled, disabled_reason = resolve_sos_enabled(values)
    if not values.get("care.module_c_enabled") or not sos_enabled:
        raise HTTPException(
            409,
            detail={
                "code": "sos_disabled",
                "reason": disabled_reason or "SOS module is not enabled",
            },
        )
    case = SOSCase(
        id=body.id,
        nurse_id=principal.user_id,
        visit_id=body.visit_id,
        test=body.test,
        events=[{"type": "sent", "at": datetime.now(UTC).isoformat(), "by": principal.user_id}],
    )
    await case.insert()
    await SOSEvent(
        id=f"{case.id}:sent", case_id=case.id, type="sent", actor_id=principal.user_id
    ).insert()
    alert_id = f"sos:{case.id}"
    await CareAlert(
        id=alert_id,
        type="sos",
        severity="critical",
        visit_id=body.visit_id,
        nurse_id=principal.user_id,
        message="A staff safety alert needs a response.",
        history=[{"action": "raised", "at": datetime.now(UTC).isoformat()}],
    ).insert()
    await audit(
        principal,
        "care.sos.send",
        "sos_case",
        case.id,
        None,
        {"status": case.status, "test": case.test},
    )
    await notify_sos(case)
    return {
        "id": case.id,
        "status": case.status,
        "sent": True,
        "sms_configured": bool(settings.sms_provider and settings.sms_staff_enabled),
    }


@router.get("/sos")
async def list_sos(
    _: Principal = Depends(require_scopes("alerts:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    cases = await SOSCase.find().sort("-created_at").to_list()
    return {
        "items": [
            case
            for case in cases
            if ctx.is_superadmin
            or ctx.reach == "all"
            or (
                case.nurse_id == ctx.user_id
                if ctx.reach == "own"
                else case.nurse_id in ctx.team_nurse_ids
            )
        ]
    }


@router.get("/sos/{case_id}/follow")
async def get_sos_live_follow(
    case_id: str,
    _: Principal = Depends(require_scopes("alerts:read")),
    ctx: ReachContext = Depends(get_care_actor),
):
    """Return current snapshots only to a responder whose reach includes this nurse."""
    case = await SOSCase.find_one(SOSCase.id == case_id)
    in_reach = bool(
        case
        and (
            ctx.is_superadmin
            or ctx.reach == "all"
            or (
                case.nurse_id == ctx.user_id
                if ctx.reach == "own"
                else case.nurse_id in ctx.team_nurse_ids
            )
        )
    )
    if case is None or not in_reach:
        raise HTTPException(404, detail="SOS case not found")
    values = await care_values()
    now = datetime.now(UTC)
    active = bool(
        values.get("sos.live_follow_enabled", False)
        and case.live_follow_started_at is not None
        and case.live_follow_until is not None
        and case.live_follow_stopped_at is None
        and case.live_follow_started_at <= now < case.live_follow_until
        and case.status not in {"resolved", "closed", "cancelled"}
    )
    snapshots = []
    if active:
        events = (
            await SOSEvent.find({"case_id": case.id, "type": "follow_ping"})
            .sort("-created_at")
            .limit(10)
            .to_list()
        )
        snapshots = [
            {
                "id": event.id,
                "recorded_at": event.created_at,
                "captured_at": event.details.get("captured_at"),
                "lat": event.details.get("lat"),
                "lng": event.details.get("lng"),
                "accuracy_m": event.details.get("accuracy_m"),
            }
            for event in events
            if isinstance(event.details.get("lat"), (int, float))
            and isinstance(event.details.get("lng"), (int, float))
        ]
    return {
        "case_id": case.id,
        "nurse_id": case.nurse_id,
        "active": active,
        "started_at": case.live_follow_started_at,
        "until": case.live_follow_until,
        "stopped_at": case.live_follow_stopped_at,
        "nurse_reported_safe_at": case.nurse_reported_safe_at,
        "snapshots": snapshots,
    }


@router.post("/sos/{case_id}/acknowledge")
async def acknowledge_sos(
    case_id: str,
    principal: Principal = Depends(require_scopes("alerts:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    case = await SOSCase.find_one(SOSCase.id == case_id)
    if not case or not (
        ctx.is_superadmin
        or ctx.reach == "all"
        or (
            case.nurse_id == ctx.user_id
            if ctx.reach == "own"
            else case.nurse_id in ctx.team_nurse_ids
        )
    ):
        raise HTTPException(404, detail="SOS case not found")
    case.status = "acknowledged"
    case.acknowledged_at = datetime.now(UTC)
    case.acknowledged_by = principal.user_id
    case.events.append(
        {"type": "acknowledged", "at": case.acknowledged_at.isoformat(), "by": principal.user_id}
    )
    await case.save()
    await SOSEvent(
        id=f"{case_id}:ack:{int(case.acknowledged_at.timestamp())}",
        case_id=case_id,
        type="acknowledged",
        actor_id=principal.user_id,
    ).insert()
    await audit(
        principal, "care.sos.acknowledge", "sos_case", case_id, None, {"status": case.status}
    )
    return case


@router.post("/sos/{case_id}/resolve")
async def resolve_sos_case(
    case_id: str,
    body: SOSOutcomeBody,
    principal: Principal = Depends(require_scopes("alerts:write")),
    ctx: ReachContext = Depends(get_care_actor),
):
    case = await SOSCase.find_one(SOSCase.id == case_id)
    if not case or not (
        ctx.is_superadmin
        or ctx.reach == "all"
        or (
            case.nurse_id == ctx.user_id
            if ctx.reach == "own"
            else case.nurse_id in ctx.team_nurse_ids
        )
    ):
        raise HTTPException(404, detail="SOS case not found")
    if case.status in {"resolved", "closed", "cancelled"}:
        raise HTTPException(409, detail="SOS case is already closed")
    now = datetime.now(UTC)
    before = {"status": case.status, "outcome": case.outcome}
    case.status = "resolved"
    case.resolved_at = now
    case.resolved_by = principal.user_id
    case.outcome = body.outcome
    case.response_notes = body.notes.strip()
    if body.outcome == "safe":
        case.nurse_reported_safe_at = now
    event = {
        "type": "resolved",
        "at": now.isoformat(),
        "by": principal.user_id,
        "outcome": body.outcome,
        "notes": body.notes.strip(),
    }
    case.events.append(event)
    await case.save()
    await SOSEvent(
        id=f"{case_id}:resolved:{int(now.timestamp())}",
        case_id=case_id,
        type="resolved",
        actor_id=principal.user_id,
        details={"outcome": body.outcome, "notes": body.notes.strip()},
    ).insert()
    linked_alert = await CareAlert.find_one(CareAlert.id == f"sos:{case_id}")
    if linked_alert and linked_alert.status != "resolved":
        linked_alert.status = "resolved"
        linked_alert.resolved_at = now
        linked_alert.resolved_by = principal.user_id
        linked_alert.history.append(
            {
                "action": "resolved",
                "at": now.isoformat(),
                "note": body.notes.strip(),
                "outcome": body.outcome,
            }
        )
        await linked_alert.save()
    await audit(
        principal,
        "care.sos.resolve",
        "sos_case",
        case_id,
        before,
        {"status": case.status, "outcome": case.outcome, "notes": body.notes.strip()},
    )
    return case


@router.get("/sos/drills")
async def list_sos_drills(
    _: Principal = Depends(require_scopes("carecfg:read")),
    _totp: Principal = Depends(require_totp_session),
):
    rows = await AuditLog.find(AuditLog.action == "care.sos.drill").sort("-at").limit(100).to_list()
    from app.modules.audit.service import record_system_event
    await record_system_event(action="audit.view.sos_drills", message="An administrator viewed SOS drill audit history.", severity="info", source="audit", user_id=_.user_id, outcome="success", event_type="activity")
    return {
        "items": [
            {
                "id": row.item_id,
                "at": row.at,
                "outcome": (row.after or {}).get("outcome"),
                "notes": (row.after or {}).get("notes"),
                "actor_id": str(row.user_id) if row.user_id else None,
            }
            for row in rows
        ]
    }


@router.post("/sos/drills", status_code=201)
async def record_sos_drill(
    body: SOSDrillBody, principal: Principal = Depends(require_scopes("carecfg:write"))
):
    """Record an administrator-entered drill result; this does not create a live SOS case."""
    from uuid import uuid4

    drill_id = f"sos-drill-{uuid4()}"
    await audit(
        principal,
        "care.sos.drill",
        "sos_drill",
        drill_id,
        None,
        {"outcome": body.outcome, "notes": body.notes.strip(), "test_only": True},
    )
    return {"id": drill_id, "outcome": body.outcome, "test_only": True}


@router.get("/data-requests")
async def data_requests(_: Principal = Depends(require_scopes("system:manage"))):
    return {"items": await CareDataRequest.find().sort("-created_at").to_list()}


@router.post("/data-requests", status_code=201)
async def create_data_request(
    body: dict, principal: Principal = Depends(require_scopes("system:manage"))
):
    row = CareDataRequest(
        id=body["id"],
        subject_id=body["subject_id"],
        request_type=body["request_type"],
        requested_by=principal.user_id,
    )
    await row.insert()
    await audit(principal, "care.data_request.create", "care_data_request", row.id, None, body)
    return row


@router.post("/clients/{client_id}/consents", status_code=201)
async def record_client_consent(
    client_id: str,
    body: ClientConsentBody,
    principal: Principal = Depends(require_scopes("clients:write")),
):
    client = await CareClient.find_one(CareClient.id == client_id)
    if client is None:
        raise HTTPException(404, detail="Client not found")
    consent_id = f"client:{client_id}:{body.type}:{body.version}"
    existing = await CareConsent.find_one(CareConsent.id == consent_id)
    if existing:
        return {
            "id": existing.id,
            "client_id": client_id,
            "type": existing.type,
            "version": existing.version,
            "accepted_at": existing.accepted_at,
            "duplicate": True,
        }
    row = CareConsent(
        id=consent_id,
        user_id=principal.user_id,
        client_id=client_id,
        type=body.type,
        version=body.version,
        source="staff_recorded",
    )
    await row.insert()
    await audit(
        principal,
        "care.client.consent.record",
        "care_consent",
        consent_id,
        None,
        {"client_id": client_id, "type": body.type, "version": body.version},
    )
    return {
        "id": row.id,
        "client_id": client_id,
        "type": row.type,
        "version": row.version,
        "accepted_at": row.accepted_at,
        "duplicate": False,
    }


@router.get("/data-requests/clients/{client_id}/export")
async def export_client_data(
    client_id: str, principal: Principal = Depends(require_scopes("system:manage"))
):
    # Export the care records held for a client and audit the access.
    client = await CareClient.find_one(CareClient.id == client_id)
    if client is None:
        raise HTTPException(404, detail="Client not found")
    places = await CarePlace.find(CarePlace.client_id == client_id).to_list()
    stays = await PlaceStay.find(PlaceStay.client_id == client_id).to_list()
    visits = await Visit.find(Visit.client_id == client_id).to_list()
    visit_ids = [visit.id for visit in visits]
    notes = await VisitNote.find({"visit_id": {"$in": visit_ids}}).to_list() if visit_ids else []
    events = await VisitEvent.find({"visit_id": {"$in": visit_ids}}).to_list() if visit_ids else []
    photos = await VisitPhoto.find({"visit_id": {"$in": visit_ids}}).to_list() if visit_ids else []
    consents = await CareConsent.find(CareConsent.client_id == client_id).to_list()
    payload = {
        "client": client.model_dump(mode="json", exclude={"_id"}),
        "places": [row.model_dump(mode="json", exclude={"_id"}) for row in places],
        "stays": [row.model_dump(mode="json", exclude={"_id"}) for row in stays],
        "visits": [row.model_dump(mode="json", exclude={"_id"}) for row in visits],
        "visit_notes": [row.model_dump(mode="json", exclude={"_id"}) for row in notes],
        "visit_events": [row.model_dump(mode="json", exclude={"_id"}) for row in events],
        "photo_metadata": [row.model_dump(mode="json", exclude={"_id"}) for row in photos],
        "consents": [row.model_dump(mode="json", exclude={"_id"}) for row in consents],
        "exported_at": datetime.now(UTC).isoformat(),
    }
    await audit(
        principal,
        "care.data_subject.export",
        "care_client",
        client_id,
        None,
        {"place_count": len(places), "visit_count": len(visits), "photo_count": len(photos)},
    )
    return payload


@router.post("/data-requests/clients/{client_id}/anonymise")
async def anonymise_client_data(
    client_id: str, principal: Principal = Depends(require_scopes("system:manage"))
):
    # Anonymise the client profile and remove associated photo assets.
    settings = get_settings()
    client = await CareClient.find_one(CareClient.id == client_id)
    if client is None:
        raise HTTPException(404, detail="Client not found")
    visits = await Visit.find(Visit.client_id == client_id).to_list()
    visit_ids = [visit.id for visit in visits]
    photos = await VisitPhoto.find({"visit_id": {"$in": visit_ids}}).to_list() if visit_ids else []
    if photos and not (
        settings.cloudinary_cloud_name
        and settings.cloudinary_api_key
        and settings.cloudinary_api_secret
    ):
        raise HTTPException(
            503, detail="Photo storage is not configured; no client data was changed"
        )
    try:
        for photo in photos:
            await purge_photo_for_data_request(photo, settings)
    except Exception as exc:
        raise HTTPException(
            503,
            detail="Photo deletion is incomplete; retry the request after checking photo storage",
        ) from exc
    try:
        cleared_visit_notes = await purge_notes_for_data_request(visit_ids)
    except Exception as exc:
        raise HTTPException(
            503,
            detail="Visit notes could not be cleared; check the care database and retry",
        ) from exc
    before = {
        "display_name": client.display_name,
        "notes_for_nurse": client.notes_for_nurse,
        "status": client.status,
    }
    client.display_name = "Removed client"
    client.notes_for_nurse = ""
    client.status = "anonymised"
    client.assigned_nurse_ids = []
    client.supervisor_id = None
    client.photo_allowed = False
    client.updated_at = datetime.now(UTC)
    await client.save()
    await audit(
        principal,
        "care.data_subject.anonymise",
        "care_client",
        client_id,
        before,
        {
            "display_name": "Removed client",
            "notes_cleared": True,
            "visit_notes_cleared": cleared_visit_notes,
            "photos_deleted": len(photos),
        },
    )
    return {
        "client_id": client_id,
        "status": "anonymised",
        "photos_deleted": len(photos),
        "visit_notes_cleared": cleared_visit_notes,
        "notes_cleared": True,
    }


@router.get("/ops/backup/health")
async def ops_backup_health(
    request: Request,
    _: Principal = Depends(require_scopes("system:manage")),
):
    """Live, secret-safe diagnostics for internal and GitHub backup paths."""
    settings = get_settings()
    return await build_backup_health(
        settings, scheduler_running=bool(getattr(request.app.state, "backup_scheduler_running", False))
    )


@router.post("/ops/backup/internal/run")
async def run_internal_backup_test(
    body: BackupTestBody,
    principal: Principal = Depends(require_scopes("system:manage")),
):
    """Run a real encrypted backup now; it never restores over or changes the live database."""
    if not body.confirm:
        raise HTTPException(status_code=422, detail="Confirm that you want to create a real encrypted backup.")
    settings = get_settings()
    if not settings.backup_enabled:
        raise HTTPException(status_code=409, detail="Internal backups are disabled (NEST_BACKUP_ENABLED=false).")
    if _backup_run_lock.locked():
        raise HTTPException(status_code=409, detail="An internal backup test is already running in this process.")

    async with _backup_run_lock:
        diagnostics = await build_backup_health(
            settings, scheduler_running=False, include_github=False
        )
        required = {"config", "database", "storage", "encryption"}
        blocked = [item for item in diagnostics["internal"]["checks"]
                   if item["key"] in required and item["status"] != "ready"]
        if blocked:
            raise HTTPException(
                status_code=409,
                detail={"message": "Internal backup preflight failed. Fix the listed checks first.",
                        "checks": blocked},
            )

        from app.jobs import run_db_backup

        results = await run_db_backup(force=True)
        failed = [label for label, result in results.items() if result.get("status") == "failed"]
        succeeded = [label for label, result in results.items() if result.get("status") == "succeeded"]
        if failed or not succeeded:
            run_status = "failed" if failed else "skipped"
        else:
            run_status = "succeeded"
        try:
            await audit(
                principal, "care.backup.internal_test", "backup", "internal",
                after={"status": run_status, "databases": sorted(succeeded), "failed": sorted(failed)},
            )
        except Exception:
            # Backup outcome must be returned even if the audit store is temporarily unavailable.
            pass
        return {"status": run_status, "results": results, "message": (
            "The internal backup completed and the B2 marker was written." if run_status == "succeeded"
            else "The internal backup did not complete. Review the per-database result and backend logs."
        )}


@router.get("/ops/backup/drill")
async def ops_restore_drill_status(_: Principal = Depends(require_scopes("system:manage"))):
    """Latest automatic restore drill result for each database."""
    from app.core.restore_drill import drill_lock, latest_drills

    return {"running": drill_lock.locked(), "results": await latest_drills()}


@router.post("/ops/backup/drill/run")
async def run_restore_drill_now(
    body: BackupTestBody,
    principal: Principal = Depends(require_scopes("system:manage")),
):
    """Restore the latest backups into a throwaway database; live data is only read."""
    if not body.confirm:
        raise HTTPException(status_code=422, detail="Confirm that you want to run a restore drill.")
    from app.core.restore_drill import drill_lock
    from app.jobs import run_restore_drill

    if drill_lock.locked():
        raise HTTPException(status_code=409, detail="A restore drill is already running.")
    results = await run_restore_drill("manual")
    if not results:
        raise HTTPException(status_code=409, detail="The drill did not run. Check the backup settings and backend logs.")
    try:
        await audit(principal, "care.backup.restore_drill", "backup", "drill",
                    after={label: result["status"] for label, result in results.items()})
    except Exception:
        pass
    return {"results": results}


@router.post("/ops/backup/github/run")
async def dispatch_github_backup_test(
    body: BackupTestBody,
    principal: Principal = Depends(require_scopes("system:manage")),
):
    """Dispatch the repository's real backup.yml workflow; force opts into a full fallback dump."""
    if not body.confirm:
        raise HTTPException(status_code=422, detail="Confirm that you want to dispatch the GitHub backup workflow.")
    result = await github_builds.dispatch_backup_workflow(force=body.force)
    try:
        await audit(
            principal, "care.backup.github_dispatch", "backup", "github",
            after={"status": result["status"], "force": result["force"],
                   "workflow_run_id": result.get("workflow_run_id")},
        )
    except Exception:
        pass
    return result


async def _last_backup_status(settings) -> dict:
    """Last backup per database from the B2 marker; never raises into the status page."""
    try:
        from app.core.db_backup import latest_status

        return await latest_status(settings)
    except Exception:
        return {}


@router.get("/ops/status")
async def ops_status(_: Principal = Depends(require_scopes("system:manage"))):
    settings = get_settings()
    return {
        "database_configured": bool(settings.care_mongodb_uri or settings.mongodb_uri),
        "b2_configured": bool(
            settings.b2_endpoint
            and settings.b2_key
            and settings.b2_secret
            and settings.backup_bucket
        ),
        "photo_storage_configured": bool(
            settings.cloudinary_cloud_name
            and settings.cloudinary_api_key
            and settings.cloudinary_api_secret
        ),
        "push_sender": settings.push_sender,
        "restore_test_status": "owner-maintained care setting",
        "backup_enabled": settings.backup_enabled and bool(settings.backup_passphrase),
        "last_backup": await _last_backup_status(settings),
    }
