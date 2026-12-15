"""Secret-safe diagnostics for the internal and GitHub backup paths."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from urllib.parse import urlparse
from typing import Any

from app.core import db
from app.core.db_backup import latest_status
from app.modules.app_releases import github_builds


def _check(key: str, label: str, status: str, detail: str, missing: list[str] | None = None) -> dict:
    item = {"key": key, "label": label, "status": status, "detail": detail}
    if missing:
        item["missing"] = missing
    return item


def _endpoint_valid(value: str) -> bool:
    try:
        parsed = urlparse(value.strip())
    except ValueError:
        return False
    return parsed.scheme == "https" and bool(parsed.hostname)


def _backup_config(settings: Any) -> tuple[list[str], bool]:
    required = {
        "NEST_B2_ENDPOINT": settings.b2_endpoint,
        "NEST_B2_KEY": settings.b2_key,
        "NEST_B2_SECRET": settings.b2_secret,
        "NEST_BACKUP_BUCKET": settings.backup_bucket,
        "NEST_BACKUP_PASSPHRASE": settings.backup_passphrase,
        "NEST_MONGODB_URI": settings.mongodb_uri,
    }
    missing = [name for name, value in required.items() if not str(value or "").strip()]
    endpoint_ok = bool(settings.b2_endpoint and _endpoint_valid(settings.b2_endpoint))
    return missing, endpoint_ok


async def _storage_access(settings: Any) -> tuple[str, str]:
    """Check B2 bucket access without writing/deleting objects or exposing provider errors."""
    storage_values = {
        "NEST_B2_ENDPOINT": settings.b2_endpoint,
        "NEST_B2_KEY": settings.b2_key,
        "NEST_B2_SECRET": settings.b2_secret,
        "NEST_BACKUP_BUCKET": settings.backup_bucket,
    }
    missing = [name for name, value in storage_values.items() if not str(value or "").strip()]
    if missing:
        return "missing", "Missing backend storage settings: " + ", ".join(missing)
    if not _endpoint_valid(settings.b2_endpoint):
        return "failed", "NEST_B2_ENDPOINT must be a valid HTTPS S3-compatible endpoint."
    try:
        from app.core.db_backup import _s3

        client = await asyncio.to_thread(
            _s3, settings.b2_endpoint, settings.b2_key, settings.b2_secret
        )
        await asyncio.to_thread(client.head_bucket, Bucket=settings.backup_bucket)
    except Exception as exc:
        # Error messages from S3-compatible providers can contain host or account details.
        return "failed", f"The bucket access check failed ({type(exc).__name__}). Check the endpoint, key permissions and bucket name."
    return "ready", "The backend reached the configured bucket. A full backup run is still needed to verify upload permissions."


async def _last_backups(settings: Any) -> dict[str, dict | None]:
    try:
        markers = await latest_status(settings)
    except Exception:
        return {"primary": None, "care": None}
    now = datetime.now(UTC)
    out: dict[str, dict | None] = {}
    for label in ("primary", "care"):
        marker = markers.get(label) if isinstance(markers, dict) else None
        if not marker:
            out[label] = None
            continue
        try:
            finished = datetime.fromisoformat(str(marker["finishedAt"]))
            if finished.tzinfo is None:
                finished = finished.replace(tzinfo=UTC)
            age_seconds = max(0, int((now - finished).total_seconds()))
            max_age_seconds = int(float(settings.backup_max_age_hours) * 3600)
            out[label] = {
                "finished_at": finished.isoformat(),
                "age_seconds": age_seconds,
                "fresh": 0 <= (now - finished).total_seconds() < max_age_seconds,
                "source": str(marker.get("source") or "unknown"),
                "size": marker.get("size"),
                "documents": marker.get("documents"),
            }
        except (KeyError, TypeError, ValueError, OverflowError):
            out[label] = None
    return out


async def build_backup_health(
    settings: Any, *, scheduler_running: bool = False, include_github: bool = True
) -> dict:
    missing, endpoint_ok = _backup_config(settings)
    async def safe_ping(ping) -> bool:
        try:
            return bool(await ping())
        except Exception:
            return False

    main_live, care_live = await asyncio.gather(safe_ping(db.ping), safe_ping(db.ping_care))
    storage_status, storage_detail = await _storage_access(settings)

    if not settings.mongodb_uri:
        database_status, database_detail = "missing", "NEST_MONGODB_URI is not configured."
    elif main_live and care_live:
        database_status, database_detail = "ready", "Primary and care MongoDB connections answered a live ping."
    elif main_live:
        database_status, database_detail = "warning", "The primary database answered; the care database did not."
    else:
        database_status, database_detail = "failed", "The application database did not answer a live ping."

    if not settings.backup_enabled:
        enabled_status, enabled_detail = "warning", "Internal backups are switched off (NEST_BACKUP_ENABLED=false)."
    elif not settings.backup_passphrase:
        enabled_status, enabled_detail = "missing", "NEST_BACKUP_PASSPHRASE is required; unencrypted backups are refused."
    else:
        enabled_status, enabled_detail = "ready", "Internal backups are enabled and an encryption passphrase is configured."

    if not settings.scheduler_enabled or not settings.mongodb_uri:
        scheduler_status = "warning"
        scheduler_detail = "The application scheduler cannot run the nightly backup in this deployment."
    elif scheduler_running:
        scheduler_status = "ready"
        scheduler_detail = f"Nightly backup job is scheduled for {settings.backup_hour:02d}:{settings.backup_minute:02d} ({settings.tz})."
    else:
        scheduler_status = "warning"
        scheduler_detail = "Scheduler is configured but is not currently reporting as running. Check deployment startup and logs."

    config_status = "missing" if missing else "ready"
    if not endpoint_ok and "NEST_B2_ENDPOINT" not in missing:
        config_status = "failed"

    internal_checks = [
        _check("config", "Required backend variables", config_status,
               "All required values are present." if config_status == "ready" else "The backend backup configuration is incomplete or invalid.", missing),
        _check("database", "Live database connections", database_status, database_detail),
        _check("storage", "Backblaze B2 bucket access", storage_status, storage_detail),
        _check("encryption", "Backup encryption", enabled_status, enabled_detail),
        _check("scheduler", "Nightly internal scheduler", scheduler_status, scheduler_detail),
    ]

    markers = await _last_backups(settings)
    for label, title in (("primary", "Primary database"), ("care", "Care database")):
        marker = markers[label]
        if marker is None:
            internal_checks.append(_check(f"last-{label}", f"Latest {title.lower()} backup", "missing",
                                          "No valid latest.json marker was found in B2."))
        else:
            is_fresh = marker["fresh"]
            age_hours = marker["age_seconds"] / 3600
            internal_checks.append(_check(
                f"last-{label}", f"Latest {title.lower()} backup", "ready" if is_fresh else "warning",
                f"{age_hours:.1f} hours old; source: {marker['source']}; {marker.get('documents', 0)} documents."
            ))

    if include_github:
        try:
            github = await github_builds.backup_workflow_health()
        except Exception as exc:
            # A GitHub diagnostics failure must not hide the internal backup status.
            github = {
                "configured": bool(settings.github_repo and settings.github_token),
                "repository": settings.github_repo or None,
                "status": "failed",
                "detail": f"GitHub diagnostics failed ({type(exc).__name__}).",
                "workflow": {"status": "unknown", "name": "backup.yml"},
                "secrets": {"status": "unknown", "required": [], "optional": [], "missing": []},
                "variables": {"status": "unknown", "optional": [], "present": []},
                "runs": [], "runs_status": "unknown",
            }
    else:
        github = {}
    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "internal": {
            "ready": all(item["status"] == "ready" for item in internal_checks),
            "checks": internal_checks,
            "last_backups": markers,
            "schedule": {
                "enabled": bool(settings.scheduler_enabled and settings.backup_enabled),
                "hour": settings.backup_hour,
                "minute": settings.backup_minute,
                "timezone": settings.tz,
            },
        },
        "github": github,
    }
