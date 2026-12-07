"""All-writable-site-content ZIP export and import support.

The archive deliberately excludes operational, personal, audit, authentication and care data.
IDs are retained so references between content records remain stable during a restore.
"""

from __future__ import annotations

import io
import json
import posixpath
import stat
import zlib
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, Request, UploadFile
from fastapi.responses import Response

from app.core.deps import Principal, require_scopes
from app.core.errors import ValidationFailed
from app.core.rate_limit import client_ip
from app.core.security import hash_ip
from app.core.storage import Bucket, content_disposition, get_storage
from app.modules.areas.models import Area
from app.modules.articles.models import Article
from app.modules.audit import service as audit
from app.modules.faqs.models import Faq
from app.modules.jobs.models import Job
from app.modules.media.models import Media
from app.modules.media.service import MAX_UPLOAD_BYTES, detect_image_type
from app.modules.pages.models import ContentPage
from app.modules.pricing.models import PricingBlock
from app.modules.services.models import Service
from app.modules.settings import repository as settings_repo
from app.modules.settings import service as settings_service
from app.modules.team.models import TeamMember
from app.modules.testimonials.models import Testimonial

router = APIRouter(prefix="/admin/content-transfer", tags=["admin-content-transfer"])
CanRead = Depends(require_scopes("content:read"))
CanWrite = Depends(require_scopes("content:write"))

FORMAT = "bloomwell-content-archive"
VERSION = 1
MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 1024
MAX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024
MAX_RECORDS_PER_COLLECTION = 10_000
MAX_MEDIA_RECORDS = 2_000
MAX_COMPRESSION_RATIO = 10_000
COLLECTIONS: tuple[tuple[str, type[Any]], ...] = (
    ("services", Service),
    ("team", TeamMember),
    ("faqs", Faq),
    ("testimonials", Testimonial),
    ("areas", Area),
    ("pricing", PricingBlock),
    ("articles", Article),
    ("pages", ContentPage),
    ("careers", Job),
)
PUBLIC_SETTING_GROUPS = ("business", "home", "forms", "theme", "seo", "site")


def _json(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True).encode("utf-8")


def _safe_name(name: str) -> str:
    return posixpath.normpath(name).lstrip("/")


def _archive_info() -> dict[str, Any]:
    return {
        "format": FORMAT,
        "version": VERSION,
        "created_at": datetime.now(UTC).isoformat(),
        "id_policy": "MongoDB IDs are retained to keep content references stable.",
        "collections": [name for name, _ in COLLECTIONS],
        "settings": list(PUBLIC_SETTING_GROUPS),
        "asset_path": "assets/media/{media_id}.{extension}",
    }


async def _records(model: type[Any]) -> list[dict[str, Any]]:
    docs = await model.find({"deleted_at": None}).sort("created_at").to_list()
    return [doc.model_dump(mode="json", exclude={"deleted_at"}) for doc in docs]


async def _settings() -> dict[str, dict[str, Any]]:
    values = settings_service._values_with_defaults(await settings_repo.get_values())
    return {
        group: {key.split(".", 1)[1]: value for key, value in values.items() if key.startswith(f"{group}.")}
        for group in PUBLIC_SETTING_GROUPS
    }


async def build_archive(*, sample: bool = False) -> bytes:
    output = io.BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        manifest = _archive_info()
        manifest["sample"] = sample
        archive.writestr("README.md", _readme(sample))
        archive.writestr("manifest.json", _json(manifest))
        if sample:
            for name, _ in COLLECTIONS:
                archive.writestr(f"content/{name}.json", _json([]))
            archive.writestr("content/media.json", _json([]))
            archive.writestr("settings/site.json", _json({group: {} for group in PUBLIC_SETTING_GROUPS}))
            archive.writestr("assets/.keep", b"")
            return output.getvalue()

        for name, model in COLLECTIONS:
            archive.writestr(f"content/{name}.json", _json(await _records(model)))
        archive.writestr("settings/site.json", _json(await _settings()))
        media_records = await _records(Media)
        for record in media_records:
            media_id = str(record["id"])
            extension = str(record.get("mime", "application/octet-stream")).split("/")[-1]
            extension = {"jpeg": "jpg", "svg+xml": "svg"}.get(extension, extension)
            asset_name = f"assets/media/{media_id}.{extension}"
            try:
                data = await get_storage().get(Bucket.PUBLIC, str(record["storage_key"]))
            except Exception:
                # Keep metadata even if a legacy object is unavailable; the importer reports it.
                continue
            archive.writestr(asset_name, data)
            record["asset"] = asset_name
        archive.writestr("content/media.json", _json(media_records))
    return output.getvalue()


def _readme(sample: bool) -> str:
    suffix = " This is a blank template." if sample else ""
    return f"""# Bloomwell content archive\n\nFormat: `{FORMAT}`\nVersion: `{VERSION}`\n\nThis ZIP contains writable public-site content only.{suffix}\n\n## Layout\n\n- `manifest.json` describes the archive format and included collections.\n- `content/<collection>.json` contains complete admin records, including drafts.\n- `content/media.json` contains media metadata.\n- `assets/media/` contains the corresponding JPG, PNG or WebP files when available.\n- `settings/site.json` contains editable public site settings such as business details, homepage copy, theme and hero image URLs.\n\nIDs are retained so service, team and article media references remain connected. Import adds or updates records by ID; it does not delete records missing from the archive. Review the import preview before applying it.\n"""


def _load_json(archive: ZipFile, name: str, default: Any) -> Any:
    try:
        value = json.loads(archive.read(name))
    except KeyError:
        return default
    except (UnicodeDecodeError, json.JSONDecodeError, BadZipFile, RuntimeError, EOFError, OSError, zlib.error) as exc:
        raise ValidationFailed(f"Invalid JSON in {name}.", {name: "invalid JSON"}) from exc
    return value


def _validate_archive(data: bytes) -> ZipFile:
    if len(data) > MAX_ARCHIVE_BYTES:
        raise ValidationFailed("The content archive is too large.", {"file": "100 MB maximum"})
    try:
        archive = ZipFile(io.BytesIO(data))
        infos = archive.infolist()
        if len(infos) > MAX_ARCHIVE_ENTRIES:
            raise ValidationFailed("The archive contains too many entries.", {"file": f"{MAX_ARCHIVE_ENTRIES} entries maximum"})
        names = [info.filename for info in infos]
        if len(names) != len(set(names)):
            raise ValidationFailed("The archive contains duplicate paths.", {"file": "duplicate path"})
        total_uncompressed = 0
        for info in infos:
            name = info.filename
            parts = name.split("/")
            if not name or any(part in {"", ".", ".."} for part in parts) or "\x00" in name or "\\" in name or _safe_name(name) != name or name.startswith("/"):
                raise ValidationFailed("The archive contains an unsafe path.", {"file": "unsafe path"})
            if info.is_dir() or info.flag_bits & 0x1:
                raise ValidationFailed("The archive contains an unsupported entry.", {"file": "directory or encrypted entry"})
            mode = (info.external_attr >> 16) & 0xFFFF
            if stat.S_ISLNK(mode) or stat.S_ISDIR(mode):
                raise ValidationFailed("The archive contains an unsafe file entry.", {"file": "symlink or directory"})
            if info.file_size > MAX_ARCHIVE_BYTES:
                raise ValidationFailed("An archive entry is too large.", {"file": "entry too large"})
            total_uncompressed += info.file_size
            if total_uncompressed > MAX_UNCOMPRESSED_BYTES:
                raise ValidationFailed("The archive expands beyond the allowed limit.", {"file": "expanded archive too large"})
            if info.file_size > 1_000_000 and info.compress_size and info.file_size / info.compress_size > MAX_COMPRESSION_RATIO:
                raise ValidationFailed("The archive has an unsafe compression ratio.", {"file": "possible decompression bomb"})
        manifest = _load_json(archive, "manifest.json", {})
        expected_collections = {name for name, _ in COLLECTIONS}
        declared_collections = manifest.get("collections") if isinstance(manifest, dict) else None
        declared_settings = manifest.get("settings") if isinstance(manifest, dict) else None
        if (
            not isinstance(manifest, dict)
            or manifest.get("format") != FORMAT
            or manifest.get("version") != VERSION
            or not isinstance(declared_collections, list)
            or not isinstance(declared_settings, list)
            or not all(isinstance(item, str) for item in (*declared_collections, *declared_settings))
            or len(declared_collections) != len(set(declared_collections))
            or len(declared_settings) != len(set(declared_settings))
            or set(declared_collections) != expected_collections
            or set(declared_settings) != set(PUBLIC_SETTING_GROUPS)
        ):
            raise ValidationFailed("This is not a supported Bloomwell content archive.", {"file": "unsupported format"})
        return archive
    except ValidationFailed:
        raise
    except (BadZipFile, OSError, RuntimeError, EOFError) as exc:
        raise ValidationFailed("Choose a valid ZIP archive.", {"file": "invalid ZIP"}) from exc


async def _read_upload(file: UploadFile) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_ARCHIVE_BYTES:
            raise ValidationFailed("The content archive is too large.", {"file": "100 MB maximum"})
        chunks.append(chunk)
    return b"".join(chunks)


def _record_payload(record: dict[str, Any]) -> dict[str, Any]:
    payload = dict(record)
    record_id = payload.pop("id", None)
    payload.pop("created_at", None)
    payload.pop("updated_at", None)
    payload.pop("revision_id", None)
    payload.pop("deleted_at", None)
    if record_id:
        payload["id"] = record_id
    return payload


def _preflight_archive(archive: ZipFile) -> tuple[dict[str, list[dict[str, Any]]], list[dict[str, Any]], dict[str, dict[str, Any]]]:
    collections: dict[str, list[dict[str, Any]]] = {}
    for name, model in COLLECTIONS:
        records = _load_json(archive, f"content/{name}.json", [])
        if not isinstance(records, list) or len(records) > MAX_RECORDS_PER_COLLECTION:
            raise ValidationFailed(f"content/{name}.json must contain at most {MAX_RECORDS_PER_COLLECTION} records.", {name: "invalid record list"})
        for record in records:
            if not isinstance(record, dict):
                raise ValidationFailed(f"content/{name}.json contains an invalid record.", {name: "invalid record"})
            try:
                model.model_validate(_record_payload(record))
            except Exception as exc:
                raise ValidationFailed(f"content/{name}.json contains an invalid record.", {name: "schema validation failed"}) from exc
        collections[name] = records

    media_records = _load_json(archive, "content/media.json", [])
    if not isinstance(media_records, list) or len(media_records) > MAX_MEDIA_RECORDS:
        raise ValidationFailed(f"content/media.json must contain at most {MAX_MEDIA_RECORDS} records.", {"media": "invalid record list"})
    names = set(archive.namelist())
    for record in media_records:
        if not isinstance(record, dict):
            raise ValidationFailed("content/media.json contains an invalid record.", {"media": "invalid record"})
        asset = record.get("asset")
        if asset is not None and (not isinstance(asset, str) or not asset.startswith("assets/media/") or asset not in names):
            raise ValidationFailed("A media record references an invalid asset path.", {"media": "asset must be under assets/media"})
        if not asset:
            continue
        try:
            raw_asset = archive.read(asset)
            if len(raw_asset) > MAX_UPLOAD_BYTES or detect_image_type(raw_asset) is None:
                raise ValidationFailed("A media asset is not a supported image within the size limit.", {"media": "invalid image"})
            payload = _record_payload(record)
            payload.update({"storage_key": "media/preflight", "public_url": "", "mime": detect_image_type(raw_asset)[0], "size_bytes": len(raw_asset), "uploaded_by": None})
            Media.model_validate(payload)
        except ValidationFailed:
            raise
        except Exception as exc:
            raise ValidationFailed("content/media.json contains an invalid record.", {"media": "schema validation failed"}) from exc

    settings = _load_json(archive, "settings/site.json", {})
    if not isinstance(settings, dict) or set(settings) - set(PUBLIC_SETTING_GROUPS):
        raise ValidationFailed("settings/site.json contains an invalid setting group.", {"settings": "unknown group"})
    values = settings_service._values_with_defaults({})
    # Validate setting names and primitive types without mutating the database.
    for group, changes in settings.items():
        if not isinstance(changes, dict):
            raise ValidationFailed("settings/site.json groups must be objects.", {group: "invalid group"})
        for suffix, value in changes.items():
            key = f"{group}.{suffix}"
            if key not in values or not settings_service._same_kind(values[key], value):
                raise ValidationFailed("settings/site.json contains an invalid setting.", {key: "unknown setting or invalid type"})
    return collections, media_records, settings


async def _upsert(model: type[Any], record: dict[str, Any]) -> str:
    payload = _record_payload(record)
    record_id = payload.get("id")
    if record_id and PydanticObjectId.is_valid(record_id):
        payload["id"] = PydanticObjectId(record_id)
        existing = await model.get(payload["id"])
        if existing is not None:
            payload.pop("id", None)
            await existing.set(payload)
            return str(existing.id)
    payload.pop("id", None)
    created = model(**payload)
    await created.insert()
    return str(created.id)


async def import_archive(principal: Principal, data: bytes, ip_hash: str | None) -> dict[str, Any]:
    archive = _validate_archive(data)
    collections, media_records, settings = _preflight_archive(archive)
    counts: dict[str, int] = {}
    written_keys: list[str] = []
    try:
        for name, model in COLLECTIONS:
            records = collections[name]
            for record in records:
                await _upsert(model, record)
            counts[name] = len(records)
        media_count = 0
        missing_assets: list[str] = []
        for record in media_records:
            asset = record.get("asset")
            if not asset:
                missing_assets.append(str(record.get("id", "unknown")))
                continue
            raw_asset = archive.read(asset)
            mime = detect_image_type(raw_asset)[0]
            extension = mime.split("/")[-1]
            key = f"media/import-{uuid4().hex}.{extension}"
            await get_storage().put(Bucket.PUBLIC, key, raw_asset, mime)
            written_keys.append(key)
            payload = _record_payload(record)
            payload.update({"storage_key": key, "public_url": "", "mime": mime, "size_bytes": len(raw_asset), "uploaded_by": None})
            await _upsert(Media, payload)
            media_count += 1
        counts["media"] = media_count
        if isinstance(settings, dict):
            for group in PUBLIC_SETTING_GROUPS:
                changes = settings.get(group, {})
                if isinstance(changes, dict) and changes:
                    await settings_service.patch_group(principal, group, changes, ip_hash)
    except Exception:
        for key in written_keys:
            try:
                await get_storage().delete(Bucket.PUBLIC, key)
            except Exception:
                pass
        raise
    await audit.record(principal, "content.import", "content_archive", FORMAT, "Content archive", after=counts, ip_hash=ip_hash)
    return {"counts": counts, "missing_assets": missing_assets}


@router.get("/export")
async def export_content(_: Principal = CanRead) -> Response:
    data = await build_archive()
    return Response(content=data, media_type="application/zip", headers={"Content-Disposition": content_disposition("bloomwell-content-export.zip")})


@router.get("/sample")
async def sample_content(_: Principal = CanRead) -> Response:
    data = await build_archive(sample=True)
    return Response(content=data, media_type="application/zip", headers={"Content-Disposition": content_disposition("bloomwell-content-sample.zip")})


@router.post("/import")
async def import_content(
    request: Request,
    principal: Principal = CanWrite,
    file: UploadFile = File(...),
) -> dict[str, Any]:
    data = await _read_upload(file)
    return await import_archive(principal, data, hash_ip(client_ip(request)))


@router.post("/validate")
async def validate_content(file: UploadFile = File(...), _: Principal = CanRead) -> dict[str, Any]:
    archive = _validate_archive(await _read_upload(file))
    manifest = _load_json(archive, "manifest.json", {})
    collections, media, _settings = _preflight_archive(archive)
    counts = {name: len(records) for name, records in collections.items()}
    counts["media"] = len(media)
    missing_assets = [str(record.get("id", "unknown")) for record in media if not record.get("asset")]
    return {"manifest": manifest, "counts": counts, "missing_assets": missing_assets, "archive_bytes": sum(i.file_size for i in archive.infolist())}
