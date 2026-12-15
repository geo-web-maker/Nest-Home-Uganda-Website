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
from app.modules.settings.defaults import setting_defaults
from app.modules.team.models import TeamMember
from app.modules.testimonials.models import Testimonial

from . import content_transfer_sample as sample_data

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
PUBLIC_SETTING_GROUPS = ("business", "home", "about", "text", "forms", "theme", "seo", "site")
# Archives made before the About and Site-text groups existed list only these.
LEGACY_SETTING_GROUPS = ("business", "home", "forms", "theme", "seo", "site")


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


# Sections an administrator can pick when exporting or reviewing an archive.
SECTION_LABELS: dict[str, tuple[str, str, str]] = {
    "services": ("Content", "Services", "Service pages, summaries, facts and SEO"),
    "team": ("Content", "Team", "Staff profiles, roles and photos"),
    "faqs": ("Content", "FAQs", "Questions and answers, linked to services"),
    "testimonials": ("Content", "Testimonials", "Client quotes and approvals"),
    "areas": ("Content", "Areas", "Areas served, with aliases"),
    "pricing": ("Content", "Pricing", "Pricing cards"),
    "articles": ("Content", "Articles", "Care tips and articles (rich text)"),
    "pages": ("Content", "Pages", "About story, credentials and privacy (rich text)"),
    "careers": ("Content", "Careers", "Job listings"),
    "media": ("Media", "Media", "Image records and files"),
    "settings.business": ("Site settings", "Business details", "Contact details, hours, social links"),
    "settings.home": ("Site settings", "Home page", "Headline, arches, promise cards, switches"),
    "settings.about": ("Site settings", "About: mission and vision", "Mission, vision and values"),
    "settings.text": ("Site settings", "Site text", "Wording overrides for built-in page text"),
    "settings.forms": ("Site settings", "Forms", "Booking form options and wording"),
    "settings.theme": ("Site settings", "Theme", "Colours, logo and favicon"),
    "settings.seo": ("Site settings", "SEO", "Home page title and description"),
    "settings.site": ("Site settings", "Languages and hero images", "Languages and page hero images"),
    "styles": ("Styling", "Styling reference", "theme.css and the text styling guide (reference only)"),
}


def _selected(sections: set[str] | None) -> set[str]:
    chosen = set(SECTION_LABELS) if not sections else set(sections)
    unknown = chosen - set(SECTION_LABELS)
    if unknown:
        raise ValidationFailed("Unknown section: " + ", ".join(sorted(unknown)), {"sections": "unknown section"})
    return chosen


async def list_sections() -> list[dict[str, Any]]:
    """Every exportable section with its current record count (settings groups count their keys)."""
    counts: dict[str, int] = {}
    for name, model in COLLECTIONS:
        counts[name] = await model.find({"deleted_at": None}).count()
    counts["media"] = await Media.find({"deleted_at": None}).count()
    stored = await _settings()
    for group in PUBLIC_SETTING_GROUPS:
        counts[f"settings.{group}"] = len(stored[group])
    counts["styles"] = 2
    return [
        {"id": key, "group": group, "label": label, "description": description, "count": counts.get(key, 0)}
        for key, (group, label, description) in SECTION_LABELS.items()
    ]


async def build_archive(*, sample: bool = False, sections: set[str] | None = None) -> bytes:
    """Build the ZIP, optionally limited to some sections. The archive is closed before its bytes
    are read (a ZIP read while still open has no central directory and cannot be opened)."""
    chosen = _selected(sections)
    output = io.BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        manifest = _archive_info()
        manifest["sample"] = sample
        manifest["sections"] = sorted(chosen)
        archive.writestr("README.md", _readme(sample))
        archive.writestr("manifest.json", _json(manifest))
        archive.writestr("FIELD_GUIDE.md", _field_guide())
        groups_all = _sample_settings() if sample else await _settings()
        if sample:
            for name, records in sample_data.sample_collections().items():
                if name in chosen:
                    archive.writestr(f"content/{name}.json", _json(records))
            if "media" in chosen:
                archive.writestr("content/media.json", _json(sample_data.sample_media()))
                for media_id in (sample_data.MEDIA_ID, sample_data.MEDIA_ID_2):
                    archive.writestr(f"assets/media/{media_id}.png", sample_data.SAMPLE_PNG)
        else:
            for name, model in COLLECTIONS:
                if name in chosen:
                    archive.writestr(f"content/{name}.json", _json(await _records(model)))
            if "media" in chosen:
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
        picked = {g: groups_all[g] for g in PUBLIC_SETTING_GROUPS if f"settings.{g}" in chosen}
        if picked:
            archive.writestr("settings/site.json", _json(picked))
        if "styles" in chosen:
            archive.writestr("styles/theme.css", sample_data.theme_css(groups_all.get("theme", {})))
            archive.writestr("styles/TEXT_STYLES.md", sample_data.TEXT_STYLES_GUIDE)
    return output.getvalue()


def _sample_settings() -> dict[str, dict[str, Any]]:
    values = setting_defaults()
    groups = {
        group: {k.split(".", 1)[1]: v for k, v in values.items() if k.startswith(f"{group}.")}
        for group in PUBLIC_SETTING_GROUPS
    }
    for group, changes in sample_data.sample_settings_overrides().items():
        groups[group].update(changes)
    return groups


def _field_guide() -> str:
    return sample_data.field_guide(COLLECTIONS, setting_defaults(), PUBLIC_SETTING_GROUPS, settings_service.text_registry())


def _readme(sample: bool) -> str:
    suffix = (
        " This is the SAMPLE archive: every record is an unpublished draft, but settings/site.json holds"
        " all default settings plus example About and Site text values, so importing it on a live site"
        " overwrites those settings. Use it to learn the layout; see FIELD_GUIDE.md."
        if sample
        else ""
    )
    return f"""# Bloomwell content archive\n\nFormat: `{FORMAT}`\nVersion: `{VERSION}`\n\nThis ZIP contains writable public-site content only.{suffix}\n\n## Layout\n\n- `manifest.json` describes the archive format and included collections.\n- `content/<collection>.json` contains complete admin records, including drafts.\n- `content/media.json` contains media metadata.\n- `assets/media/` contains the corresponding JPG, PNG or WebP files when available.\n- `settings/site.json` contains editable public site settings: business details, homepage copy, About mission/vision/values, text overrides, theme and hero image URLs.\n- `styles/theme.css` and `styles/TEXT_STYLES.md` describe site colours and the text styling that long text may use (reference only).\n- `FIELD_GUIDE.md` lists every field and setting.\n\nIDs are retained so service, team and article media references remain connected. Import adds or updates records by ID; it does not delete records missing from the archive. Review the import preview before applying it.\n"""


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
            if info.is_dir():
                # Folder entries (added by most zip tools) carry no data: check the path, then skip.
                folder = name.rstrip("/")
                if not folder or "\x00" in folder or "\\" in folder or folder.startswith("/") or _safe_name(folder) != folder or any(part in {"", ".", ".."} for part in folder.split("/")):
                    raise ValidationFailed("The archive contains an unsafe path.", {"file": "unsafe path"})
                if info.file_size or info.flag_bits & 0x1:
                    raise ValidationFailed("The archive contains an unsupported entry.", {"file": "directory or encrypted entry"})
                continue
            parts = name.split("/")
            if not name or any(part in {"", ".", ".."} for part in parts) or "\x00" in name or "\\" in name or _safe_name(name) != name or name.startswith("/"):
                raise ValidationFailed("The archive contains an unsafe path.", {"file": "unsafe path"})
            if info.flag_bits & 0x1:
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
            or not set(LEGACY_SETTING_GROUPS) <= set(declared_settings) <= set(PUBLIC_SETTING_GROUPS)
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


# Collections whose unique database index is a natural key rather than the ID.
NATURAL_KEYS = {"services": "slug", "pricing": "key", "articles": "slug", "pages": "key"}


async def _upsert(model: type[Any], record: dict[str, Any], natural_key: str | None = None) -> str:
    """Create or update one record and return its ID (see `_upsert_ex`)."""
    return (await _upsert_ex(model, record, natural_key))[0]


async def _upsert_ex(model: type[Any], record: dict[str, Any], natural_key: str | None = None) -> tuple[str, bool]:
    """Create or update one record. Returns (ID, created).

    The payload is validated into the model first, so dates, object IDs and nested types are
    stored as real values, never as raw JSON strings. A valid ID that does not exist yet is
    re-used, which keeps links between records intact when restoring into an empty database.
    When the ID is new but a record with the same natural key (slug or key) already exists,
    that record is updated instead: the database refuses a second record with the same slug,
    and that includes records that were deleted.
    """
    payload = _record_payload(record)
    raw_id = payload.pop("id", None)
    object_id = PydanticObjectId(raw_id) if raw_id and PydanticObjectId.is_valid(str(raw_id)) else None
    validated = model.model_validate({**payload, **({"id": object_id} if object_id else {})})
    existing = await model.get(object_id) if object_id is not None else None
    if existing is None and natural_key and payload.get(natural_key):
        existing = await model.find_one({natural_key: payload[natural_key]})
    if existing is not None:
        changes = {field: getattr(validated, field) for field in payload if field in model.model_fields}
        if "deleted_at" in model.model_fields:
            changes["deleted_at"] = None  # an imported record is live again, never left deleted
        await existing.set(changes)
        return str(existing.id), False
    await validated.insert()
    return str(validated.id), True


async def _service_id_map(services: list[dict[str, Any]]) -> dict[str, str]:
    """Archive service ID -> ID of the service that already holds the same slug (when they differ)."""
    mapping: dict[str, str] = {}
    for record in services:
        raw_id, slug = str(record.get("id") or ""), record.get("slug")
        if not raw_id or not slug or not PydanticObjectId.is_valid(raw_id):
            continue
        if await Service.get(PydanticObjectId(raw_id)) is not None:
            continue
        holder = await Service.find_one({"slug": slug})
        if holder is not None and str(holder.id) != raw_id:
            mapping[raw_id] = str(holder.id)
    return mapping


def _remap(record: dict[str, Any], mapping: dict[str, str]) -> dict[str, Any]:
    """Point service references at the services that were matched by slug."""
    if not mapping:
        return record
    fixed = dict(record)
    if fixed.get("id") and str(fixed["id"]) in mapping:
        fixed["id"] = mapping[str(fixed["id"])]
    if isinstance(fixed.get("related"), list):
        fixed["related"] = [mapping.get(str(item), item) for item in fixed["related"]]
    if fixed.get("service_id") and str(fixed["service_id"]) in mapping:
        fixed["service_id"] = mapping[str(fixed["service_id"])]
    return fixed


_SKIP_COMPARE = {"id", "revision_id", "created_at", "updated_at", "deleted_at"}
_LABEL_FIELDS = ("name", "title", "question", "quote", "slug", "key", "first_name", "alt_text")
MAX_PLAN_ROWS = 300


def _label(record: dict[str, Any]) -> str:
    for field in _LABEL_FIELDS:
        value = record.get(field)
        if isinstance(value, dict):
            value = value.get("en") or next((v for v in value.values() if isinstance(v, str) and v), "")
        if isinstance(value, str) and value.strip():
            text = " ".join(value.split())
            return text if len(text) <= 90 else text[:87] + "..."
    return str(record.get("id") or "(untitled)")


def _short(value: Any) -> str:
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, sort_keys=True)
    text = " ".join(text.split())
    return text if len(text) <= 140 else text[:137] + "..."


async def _find_existing(model: type[Any], record: dict[str, Any], natural_key: str | None) -> Any | None:
    payload = _record_payload(record)
    raw_id = payload.get("id")
    existing = None
    if raw_id and PydanticObjectId.is_valid(str(raw_id)):
        existing = await model.get(PydanticObjectId(str(raw_id)))
    if existing is None and natural_key and payload.get(natural_key):
        existing = await model.find_one({natural_key: payload[natural_key]})
    return existing


def _changed_fields(model: type[Any], existing: Any, record: dict[str, Any]) -> list[dict[str, str]]:
    """Fields whose stored value differs from the archive (read-only comparison)."""
    payload = _record_payload(record)
    payload.pop("id", None)
    incoming = model.model_validate(payload).model_dump(mode="json")
    stored = existing.model_dump(mode="json")
    changes = []
    for field in payload:
        if field in _SKIP_COMPARE or field not in model.model_fields:
            continue
        if incoming.get(field) != stored.get(field):
            changes.append({"field": field, "from": _short(stored.get(field)), "to": _short(incoming.get(field))})
    return changes


async def _build_plan(
    collections: dict[str, list[dict[str, Any]]],
    media_records: list[dict[str, Any]],
    settings: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """What an import would do, without writing anything: new / replace / unchanged per record."""
    sections: list[dict[str, Any]] = []
    service_map = await _service_id_map(collections["services"])
    work = [(name, model, collections[name]) for name, model in COLLECTIONS] + [("media", Media, media_records)]
    for name, model, records in work:
        rows: list[dict[str, Any]] = []
        totals = {"new": 0, "replace": 0, "unchanged": 0}
        no_id = 0
        for record in records:
            record = _remap(record, service_map) if name != "media" else record
            existing = await _find_existing(model, record, NATURAL_KEYS.get(name))
            if existing is None:
                action, changes = "new", []
            else:
                changes = _changed_fields(model, existing, record) if name != "media" else []
                if name == "media":
                    changes = [{"field": "image file", "from": "current file", "to": "file from the archive"}]
                action = "replace" if changes or getattr(existing, "deleted_at", None) is not None else "unchanged"
                if action == "replace" and not changes:
                    changes = [{"field": "deleted record", "from": "deleted", "to": "restored"}]
            totals[action] += 1
            # With no ID (and no slug/key), nothing can be matched: every import adds another copy.
            duplicate_risk = action == "new" and not record.get("id") and not NATURAL_KEYS.get(name)
            no_id += duplicate_risk
            if len(rows) < MAX_PLAN_ROWS:
                rows.append({"action": action, "label": _label(record), "id": str(record.get("id") or ""), "changes": changes, "no_id": duplicate_risk})
        sections.append({"section": name, **totals, "no_id": no_id, "total": len(records), "rows": rows, "truncated": len(records) > len(rows)})
    current = await _settings()
    groups: list[dict[str, Any]] = []
    for group in PUBLIC_SETTING_GROUPS:
        incoming = settings.get(group)
        if not isinstance(incoming, dict) or not incoming:
            continue
        diffs = [
            {"field": key, "from": _short(current.get(group, {}).get(key)), "to": _short(value)}
            for key, value in sorted(incoming.items())
            if current.get(group, {}).get(key) != value
        ]
        groups.append({"group": group, "total": len(incoming), "changed": len(diffs), "changes": diffs[:MAX_PLAN_ROWS]})
    return {
        "sections": sections,
        "settings": groups,
        "totals": {k: sum(s[k] for s in sections) for k in ("new", "replace", "unchanged", "no_id")},
        "deletes": 0,
    }


async def import_archive(principal: Principal, data: bytes, ip_hash: str | None) -> dict[str, Any]:
    archive = _validate_archive(data)
    collections, media_records, settings = _preflight_archive(archive)
    counts: dict[str, int] = {}
    created: dict[str, int] = {}
    written_keys: list[str] = []
    try:
        service_map = await _service_id_map(collections["services"])
        for name, model in COLLECTIONS:
            records = collections[name]
            made = 0
            for record in records:
                _, was_created = await _upsert_ex(model, _remap(record, service_map), NATURAL_KEYS.get(name))
                made += was_created
            counts[name] = len(records)
            created[name] = made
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
            _, media_created = await _upsert_ex(Media, payload)
            created["media"] = created.get("media", 0) + media_created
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
    return {"counts": counts, "created": created, "missing_assets": missing_assets}


def _settings_in(archive: ZipFile) -> list[str]:
    value = _load_json(archive, "settings/site.json", {})
    return list(value) if isinstance(value, dict) else []


@router.get("/sections")
async def content_sections(_: Principal = CanRead) -> list[dict[str, Any]]:
    """Exportable sections, grouped and counted, for the export picker."""
    return await list_sections()


@router.get("/export")
async def export_content(sections: str | None = None, _: Principal = CanRead) -> Response:
    chosen = {part for part in (sections or "").split(",") if part}
    data = await build_archive(sections=chosen or None)
    name = "bloomwell-content-export.zip" if not chosen else "bloomwell-content-selection.zip"
    return Response(content=data, media_type="application/zip", headers={"Content-Disposition": content_disposition(name)})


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
    plan = await _build_plan(collections, media, _settings)
    return {"manifest": manifest, "counts": counts, "plan": plan, "settings_groups": sorted(_settings_in(archive)), "styles_included": "styles/theme.css" in archive.namelist(), "missing_assets": missing_assets, "archive_bytes": sum(i.file_size for i in archive.infolist())}
