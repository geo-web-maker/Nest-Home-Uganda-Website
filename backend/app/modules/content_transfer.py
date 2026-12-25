"""All-writable-site-content ZIP export and import support.

The archive deliberately excludes operational, personal, audit, authentication and care data.
IDs are retained so references between content records remain stable during a restore.
"""

from __future__ import annotations

import asyncio
import hashlib
import io
import json
import logging
import posixpath
import re
import stat
import struct
import zlib
from datetime import UTC, datetime
from typing import Any, Awaitable, Callable
from uuid import uuid4
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, Request, UploadFile
from fastapi.responses import Response, StreamingResponse
from pymongo.errors import DuplicateKeyError

from app.core.deps import Principal, require_scopes
from app.core.errors import AppError, ValidationFailed
from app.core.rate_limit import client_ip
from app.core.security import hash_ip
from app.core.storage import Bucket, content_disposition, get_storage, storage_problem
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
log = logging.getLogger(__name__)

FORMAT = "bloomwell-content-archive"
VERSION = 1
MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 4096
MAX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024
MAX_RECORDS_PER_COLLECTION = 10_000
MAX_MEDIA_RECORDS = 2_000
MAX_COMPRESSION_RATIO = 10_000
PROGRESS_EVERY_RECORDS = 10
TRANSIENT_ERROR_NAMES = {
    "AutoReconnect",
    "ConnectionClosedError",
    "ConnectionFailure",
    "ConnectTimeoutError",
    "EndpointConnectionError",
    "NetworkTimeout",
    "ReadTimeoutError",
    "ServerSelectionTimeoutError",
}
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


# ---- images -----------------------------------------------------------------------------------
# An archive carries images as files under assets/media/. Fields that hold an image URL may name
# such a file ("assets/media/<file>", a bare file name, or "media:<id>"); the importer swaps the
# reference for the public URL of the imported media record, and the exporter does the reverse.
MEDIA_URL = "/api/v1/public/media/{}"
_MEDIA_URL_RE = re.compile(r"(?:^|/)api/v1/public/media/([0-9a-fA-F]{24})/?$")
ASSET_PREFIX = "assets/media/"
IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
RECORD_IMAGE_FIELDS: dict[str, tuple[str, ...]] = {"services": ("hero_image_url",)}
SETTING_IMAGE_FIELDS: dict[str, tuple[str, ...]] = {"home": ("hero_image_url",), "theme": ("logo", "favicon")}
SETTING_IMAGE_MAPS: dict[str, tuple[str, ...]] = {"site": ("hero_images",)}
# Fields that hold a media ID (thumbnails and photos). They also accept a file reference.
RECORD_ID_FIELDS: dict[str, tuple[str, ...]] = {"services": ("photo_media_id",), "team": ("photo_media_id",), "articles": ("image_media_id",)}


def _media_refs(records: list[dict[str, Any]]) -> dict[str, str]:
    refs = {str(r["asset"]): str(r["id"]) for r in records if r.get("asset") and r.get("id")}
    for name in [n for n in refs if "/" in n]:
        refs.setdefault(posixpath.basename(name), refs[name])
    return refs


def _id_from_ref(value: Any, refs: dict[str, str]) -> Any:
    """`assets/media/<file>`, a bare file name or `media:<id>` -> media ID. A real ID is kept."""
    if not isinstance(value, str):
        return value
    resolved = _from_ref(value, refs)
    match = _MEDIA_URL_RE.search(resolved) if resolved != value else None
    return match.group(1) if match else value


def _map_ids(name: str, record: dict[str, Any], refs: dict[str, str]) -> dict[str, Any]:
    fields = RECORD_ID_FIELDS.get(name, ())
    return {**record, **{f: _id_from_ref(record[f], refs) for f in fields if record.get(f)}} if fields else record


def _asset_name(media_id: str, mime: Any) -> str:
    extension = str(mime or "application/octet-stream").split("/")[-1]
    extension = {"jpeg": "jpg", "svg+xml": "svg"}.get(extension, extension)
    return f"{ASSET_PREFIX}{media_id}.{extension}"


def _stable_media_id(path: str) -> str:
    """A repeatable ID for an image that arrives without one, so re-importing updates, not copies."""
    return hashlib.sha1(path.encode("utf-8")).hexdigest()[:24]


def _image_size(data: bytes, mime: str) -> tuple[int, int] | None:
    """Width and height read from the image header (no imaging library needed)."""
    try:
        if mime == "image/png":
            return struct.unpack(">II", data[16:24])
        if mime == "image/jpeg":
            i = 2
            while i + 9 < len(data):
                if data[i] != 0xFF:
                    i += 1
                    continue
                marker = data[i + 1]
                if marker == 0xFF:
                    i += 1
                    continue
                if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                    i += 2
                    continue
                if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
                    height, width = struct.unpack(">HH", data[i + 5 : i + 9])
                    return width, height
                i += 2 + struct.unpack(">H", data[i + 2 : i + 4])[0]
        if mime == "image/webp":
            kind = data[12:16]
            if kind == b"VP8 ":
                width, height = struct.unpack("<HH", data[26:30])
                return width & 0x3FFF, height & 0x3FFF
            if kind == b"VP8L":
                bits = int.from_bytes(data[21:25], "little")
                return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
            if kind == b"VP8X":
                return int.from_bytes(data[24:27], "little") + 1, int.from_bytes(data[27:30], "little") + 1
    except (struct.error, IndexError):
        return None
    return None


def _complete_media(archive: ZipFile, records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Media records with every image file in assets/media/ accounted for.

    A record with no `asset` picks up the file named after its ID; a file no record mentions
    becomes a new media record (ID taken from a 24-hex file name, otherwise derived from the path).
    """
    files = {n: n for n in archive.namelist() if n.startswith(ASSET_PREFIX) and not n.endswith("/") and n.rsplit(".", 1)[-1].lower() in IMAGE_EXTENSIONS}
    by_stem = {posixpath.splitext(posixpath.basename(n))[0]: n for n in sorted(files)}
    out: list[dict[str, Any]] = []
    referenced: set[str] = set()
    for original in records:
        record = dict(original)
        if not record.get("asset") and record.get("id") and by_stem.get(str(record["id"])):
            record["asset"] = by_stem[str(record["id"])]
        if record.get("asset"):
            referenced.add(record["asset"])
            if not PydanticObjectId.is_valid(str(record.get("id") or "")):
                record["id"] = _stable_media_id(record["asset"])
        out.append(record)
    used = {str(r["id"]) for r in out if r.get("id")}
    for name in sorted(files):
        if name in referenced:
            continue
        raw = archive.read(name)
        if len(raw) > MAX_UPLOAD_BYTES or detect_image_type(raw) is None:
            raise ValidationFailed("A file in assets/media is not a supported image within the size limit.", {"media": name})
        stem = posixpath.splitext(posixpath.basename(name))[0]
        media_id = stem if PydanticObjectId.is_valid(stem) and stem not in used else _stable_media_id(name)
        used.add(media_id)
        out.append({"id": media_id, "asset": name, "alt_text": {}})
    if len(out) > MAX_MEDIA_RECORDS:
        raise ValidationFailed(f"The archive may hold at most {MAX_MEDIA_RECORDS} images.", {"media": "too many images"})
    return out


def _from_ref(value: Any, refs: dict[str, str]) -> Any:
    """Archive image reference -> public media URL. Any other value is left as it is."""
    if not isinstance(value, str):
        return value
    ref = value.strip()
    if ref.startswith("media:"):
        media_id = ref[6:].strip()
        if not PydanticObjectId.is_valid(media_id):
            raise ValidationFailed("An image reference is not a valid media ID.", {"image": ref})
        return MEDIA_URL.format(media_id)
    if ref.startswith(ASSET_PREFIX) or ("/" not in ref and ref.rsplit(".", 1)[-1].lower() in IMAGE_EXTENSIONS):
        media_id = refs.get(ref)
        if media_id is None:
            raise ValidationFailed("An image reference points to a file that is not in the archive.", {"image": ref})
        return MEDIA_URL.format(media_id)
    return value


def _to_ref(value: Any, exported: dict[str, str]) -> Any:
    """Public media URL -> archive image path, for images that are inside the archive."""
    match = _MEDIA_URL_RE.search(value) if isinstance(value, str) else None
    if match and match.group(1).lower() in exported:
        return exported[match.group(1).lower()]
    return value


def _map_record(name: str, record: dict[str, Any], fn: Any) -> dict[str, Any]:
    fields = RECORD_IMAGE_FIELDS.get(name, ())
    return {**record, **{f: fn(record[f]) for f in fields if f in record}} if fields else record


def _map_settings(groups: dict[str, dict[str, Any]], fn: Any) -> dict[str, dict[str, Any]]:
    out = {group: dict(values) for group, values in groups.items()}
    for group, fields in SETTING_IMAGE_FIELDS.items():
        for field in fields:
            if field in out.get(group, {}):
                out[group][field] = fn(out[group][field])
    for group, fields in SETTING_IMAGE_MAPS.items():
        for field in fields:
            if isinstance(out.get(group, {}).get(field), dict):
                out[group][field] = {key: fn(value) for key, value in out[group][field].items()}
    return out


def _json(value: Any) -> bytes:
    return json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True).encode("utf-8")


def _is_transient_error(exc: Exception) -> bool:
    if isinstance(exc, (TimeoutError, ConnectionError)) or type(exc).__name__ in TRANSIENT_ERROR_NAMES:
        return True
    response = getattr(exc, "response", None)
    error = response.get("Error", {}) if isinstance(response, dict) else {}
    metadata = response.get("ResponseMetadata", {}) if isinstance(response, dict) else {}
    code = str(error.get("Code", ""))
    status = metadata.get("HTTPStatusCode")
    return code in {
        "InternalError",
        "RequestTimeout",
        "RequestTimeoutException",
        "ServiceUnavailable",
        "SlowDown",
        "Throttling",
        "ThrottlingException",
        "TooManyRequestsException",
    } or status in {429, 500, 502, 503, 504}


async def _retry_transient(
    operation: Callable[[], Awaitable[Any]],
    *,
    context: str,
    attempts: int = 3,
) -> Any:
    """Retry only transient I/O failures; all writes in this path are idempotent."""
    for attempt in range(attempts):
        try:
            return await operation()
        except Exception as exc:
            if attempt + 1 >= attempts or not _is_transient_error(exc):
                raise
            delay = 0.4 * (2**attempt)
            log.warning(
                "%s hit a transient %s; retrying attempt %s/%s in %.1fs",
                context,
                type(exc).__name__,
                attempt + 2,
                attempts,
                delay,
            )
            await asyncio.sleep(delay)
    raise RuntimeError(f"{context} failed after retries")


async def _probe_media_storage() -> str | None:
    """Write and remove a tiny file, so broken storage is reported before an import starts."""
    key = f"media/.probe-{uuid4().hex}"
    try:
        store = get_storage()
        await store.put(Bucket.PUBLIC, key, b"probe", "text/plain")
    except Exception as exc:
        log.warning("Media storage probe failed", exc_info=True)
        return storage_problem(exc) or "Storage could not save a test file. Check the API server logs."
    try:
        await store.delete(Bucket.PUBLIC, key)
    except Exception:
        log.warning("Could not remove storage probe %s", key, exc_info=True)
    return None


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
    "articles": ("Content", "Care tips", "Care tips and articles (rich text)"),
    "pages": ("Content", "Pages", "About story, credentials and privacy (rich text)"),
    "careers": ("Content", "Careers", "Job listings"),
    "privacy": ("Content", "Privacy page", "Only the privacy page, without the About pages"),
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
    counts["privacy"] = await ContentPage.find({"deleted_at": None, "key": "privacy"}).count()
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
        entry_count = 0
        expanded_bytes = 0

        def write_entry(name: str, content: bytes | str) -> None:
            """Enforce export limits before each write, not only after a large ZIP is built."""
            nonlocal entry_count, expanded_bytes
            raw = content.encode("utf-8") if isinstance(content, str) else content
            next_count = entry_count + 1
            next_expanded = expanded_bytes + len(raw)
            if next_count > MAX_ARCHIVE_ENTRIES:
                raise AppError(
                    "export_too_many_files",
                    f"This export contains more than {MAX_ARCHIVE_ENTRIES} files. Export fewer sections or split the media section into smaller batches.",
                    413,
                    {"entries": f"more than {MAX_ARCHIVE_ENTRIES} files"},
                )
            if next_expanded > MAX_UNCOMPRESSED_BYTES:
                raise AppError(
                    "export_too_large",
                    f"The export expands beyond the {MAX_UNCOMPRESSED_BYTES // (1024 * 1024)} MB archive limit. Export fewer sections or omit media, then export media separately.",
                    413,
                    {"expanded_bytes": str(next_expanded)},
                )
            archive.writestr(name, raw)
            entry_count = next_count
            expanded_bytes = next_expanded
            # BytesIO grows as compressed output is written. Stop before it consumes excessive
            # memory rather than discovering the limit only after every asset has been loaded.
            if output.tell() > MAX_ARCHIVE_BYTES:
                raise AppError(
                    "export_too_large",
                    f"The compressed export is larger than {MAX_ARCHIVE_BYTES // (1024 * 1024)} MB. Export fewer sections or omit media, then export media separately.",
                    413,
                    {"archive_bytes": str(output.tell())},
                )

        manifest = _archive_info()
        manifest["sample"] = sample
        manifest["sections"] = sorted(chosen)
        write_entry("README.md", _readme(sample))
        write_entry("manifest.json", _json(manifest))
        write_entry("FIELD_GUIDE.md", _field_guide())
        groups_all = (
            _sample_settings()
            if sample
            else await _retry_transient(_settings, context="Reading site settings for export")
        )
        if sample:
            for name, records in sample_data.sample_collections().items():
                if name == "pages" and "privacy" in chosen and name not in chosen:
                    records = [r for r in records if r.get("key") == "privacy"]
                if name in chosen or (name == "pages" and "privacy" in chosen):
                    write_entry(f"content/{name}.json", _json(records))
            if "media" in chosen:
                write_entry("content/media.json", _json(sample_data.sample_media()))
                for media_id in (sample_data.MEDIA_ID, sample_data.MEDIA_ID_2):
                    write_entry(f"assets/media/{media_id}.png", sample_data.SAMPLE_PNG)
        else:
            exported: dict[str, str] = {}  # media ID -> path of its image inside the archive
            if "media" in chosen:
                media_records = await _retry_transient(
                    lambda: _records(Media),
                    context="Reading media records for export",
                )
                for record in media_records:
                    media_id = str(record["id"])
                    asset_name = _asset_name(media_id, record.get("mime"))
                    try:
                        data = await _retry_transient(
                            lambda: get_storage().get(Bucket.PUBLIC, str(record["storage_key"])),
                            context=f"Exporting media image {media_id}",
                        )
                    except Exception as exc:
                        # A successful-looking export must not silently omit a live image. It is
                        # safer to stop and identify the broken object than produce an incomplete
                        # archive that appears restorable but is not.
                        raise AppError(
                            "export_incomplete",
                            f"Could not export media image {media_id}. The image is missing or the media store is unavailable. Check storage, then retry the export.",
                            503,
                            {"media_id": media_id},
                        ) from exc
                    if not isinstance(data, bytes) or not data or len(data) > MAX_UPLOAD_BYTES or detect_image_type(data) is None:
                        raise AppError(
                            "export_media_invalid",
                            f"Media image {media_id} is empty, corrupted or exceeds the supported image limit. Repair or replace this image before exporting the archive.",
                            422,
                            {"media_id": media_id},
                        )
                    write_entry(asset_name, data)
                    record["asset"] = asset_name
                    exported[media_id.lower()] = asset_name
                write_entry("content/media.json", _json(media_records))
            to_ref = lambda value: _to_ref(value, exported)  # noqa: E731
            for name, model in COLLECTIONS:
                if name in chosen:
                    stored_records = await _retry_transient(
                        lambda: _records(model),
                        context=f"Reading {name} records for export",
                    )
                    records = [_map_record(name, record, to_ref) for record in stored_records]
                    write_entry(f"content/{name}.json", _json(records))
            if "privacy" in chosen and "pages" not in chosen:
                pages = await _retry_transient(
                    lambda: _records(ContentPage), context="Reading the privacy page for export"
                )
                write_entry("content/pages.json", _json([p for p in pages if p.get("key") == "privacy"]))
            groups_all = _map_settings(groups_all, to_ref)
        picked = {g: groups_all[g] for g in PUBLIC_SETTING_GROUPS if f"settings.{g}" in chosen}
        if picked:
            write_entry("settings/site.json", _json(picked))
        if "styles" in chosen:
            write_entry("styles/theme.css", sample_data.theme_css(groups_all.get("theme", {})))
            write_entry("styles/TEXT_STYLES.md", sample_data.TEXT_STYLES_GUIDE)
    data = output.getvalue()
    if len(data) > MAX_ARCHIVE_BYTES:
        raise AppError(
            "export_too_large",
            f"The compressed export is larger than {MAX_ARCHIVE_BYTES // (1024 * 1024)} MB. Export fewer sections or omit media, then export media separately.",
            413,
            {"archive_bytes": str(len(data))},
        )
    return data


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
    guide = sample_data.field_guide(COLLECTIONS, setting_defaults(), PUBLIC_SETTING_GROUPS, settings_service.text_registry())
    return guide + (
        "\n## Images\n\nAny JPG, PNG or WebP under `assets/media/` is imported, with or without a record in "
        "`content/media.json`. A file named `<24-hex-id>.jpg` keeps that ID; other names get a repeatable ID, so "
        "importing again updates instead of copying. Fields that hold an image URL (service `hero_image_url`, "
        "`home.hero_image_url`, `site.hero_images.*`, `theme.logo`, `theme.favicon`) may be set to "
        "`assets/media/<file>` (or just `<file>`, or `media:<id>`); the import points them at the imported image. "
        "`photo_media_id` (the service thumbnail on the home page and Services list; also a team photo) and "
        "`image_media_id` (article image) take a media ID, or the same file reference, e.g. `\"photo_media_id\": \"assets/media/elder-thumb.jpg\"`. "
        "`hero_image_url` is the wide image at the top of the service page.\n"
    )


def _readme(sample: bool) -> str:
    suffix = (
        " This is the SAMPLE archive: every record is an unpublished draft, but settings/site.json holds"
        " all default settings plus example About and Site text values, so importing it on a live site"
        " overwrites those settings. Use it to learn the layout; see FIELD_GUIDE.md."
        if sample
        else ""
    )
    return f"""# Bloomwell content archive\n\nFormat: `{FORMAT}`\nVersion: `{VERSION}`\n\nThis ZIP contains writable public-site content only.{suffix}\n\n## Layout\n\n- `manifest.json` describes the archive format and included collections.\n- `content/<collection>.json` contains complete admin records, including drafts.\n- `content/media.json` contains media metadata.\n- `assets/media/` contains the corresponding JPG, PNG or WebP files when available.\n- `settings/site.json` contains editable public site settings: business details, homepage copy, About mission/vision/values, text overrides, theme and hero image URLs.\n- `styles/theme.css` and `styles/TEXT_STYLES.md` describe site colours and the text styling that long text may use (reference only).\n- `FIELD_GUIDE.md` lists every field and setting.\n\nImages: put any JPG, PNG or WebP in `assets/media/`; it is imported even without a record in `content/media.json` (a file named `<24-hex-id>.jpg` keeps that ID). Image URL fields (a service's `hero_image_url` is its page hero; `photo_media_id` is its thumbnail on the home page and Services list and may use the same reference; `home.hero_image_url`, `site.hero_images.*`, `theme.logo`, `theme.favicon`) may hold `assets/media/<file>` or `media:<id>` and are pointed at the imported image. Export writes them the same way.\n\nIDs are retained so service, team and article media references remain connected. Import adds or updates records by ID; it does not delete records missing from the archive. Review the import preview before applying it.\n"""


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
    archive: ZipFile | None = None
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
        if archive is not None:
            archive.close()
        raise
    except (BadZipFile, OSError, RuntimeError, EOFError) as exc:
        if archive is not None:
            archive.close()
        raise ValidationFailed("Choose a valid ZIP archive.", {"file": "invalid ZIP"}) from exc


def _validation_fields(exc: Exception, prefix: str) -> dict[str, str]:
    """Return a short, safe list of field-level Pydantic validation messages."""
    errors = getattr(exc, "errors", None)
    if not callable(errors):
        return {prefix: "schema validation failed"}
    try:
        details: dict[str, str] = {}
        for item in errors()[:6]:
            location = ".".join(str(part) for part in item.get("loc", ()) if part is not None)
            field = f"{prefix}.{location}" if location else prefix
            details[field] = str(item.get("msg") or "Invalid value")
        return details or {prefix: "schema validation failed"}
    except Exception:
        return {prefix: "schema validation failed"}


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
    early = _load_json(archive, "content/media.json", [])
    early_refs = _media_refs(_complete_media(archive, early)) if isinstance(early, list) and all(isinstance(r, dict) for r in early) else {}
    for name, model in COLLECTIONS:
        records = _load_json(archive, f"content/{name}.json", [])
        if not isinstance(records, list) or len(records) > MAX_RECORDS_PER_COLLECTION:
            raise ValidationFailed(f"content/{name}.json must contain at most {MAX_RECORDS_PER_COLLECTION} records.", {name: "invalid record list"})
        for index, record in enumerate(records):
            if not isinstance(record, dict):
                raise ValidationFailed(
                    f"content/{name}.json contains an invalid record at row {index + 1}.",
                    {f"{name}[{index + 1}]": "record must be an object"},
                )
            record.update(_map_ids(name, record, early_refs))
            try:
                model.model_validate(_record_payload(record))
            except Exception as exc:
                raise ValidationFailed(
                    f"content/{name}.json has an invalid record at row {index + 1}.",
                    _validation_fields(exc, f"{name}[{index + 1}]"),
                ) from exc
        collections[name] = records

    media_records = _load_json(archive, "content/media.json", [])
    if not isinstance(media_records, list) or len(media_records) > MAX_MEDIA_RECORDS:
        raise ValidationFailed(f"content/media.json must contain at most {MAX_MEDIA_RECORDS} records.", {"media": "invalid record list"})
    names = set(archive.namelist())
    for index, record in enumerate(media_records):
        if not isinstance(record, dict):
            raise ValidationFailed(
                f"content/media.json contains an invalid record at row {index + 1}.",
                {f"media[{index + 1}]": "record must be an object"},
            )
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
            raise ValidationFailed(
                f"content/media.json has an invalid record at row {index + 1}.",
                _validation_fields(exc, f"media[{index + 1}]"),
            ) from exc

    media_records = _complete_media(archive, media_records)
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
    # Image references (asset paths, bare file names, media:<id>) become the media's public URL.
    refs = _media_refs(media_records)
    collections = {n: [_map_record(n, r, lambda v: _from_ref(v, refs)) for r in rs] for n, rs in collections.items()}
    settings = _map_settings(settings, lambda v: _from_ref(v, refs))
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
    try:
        await validated.insert()
        return str(validated.id), True
    except DuplicateKeyError:
        # Two identical imports can overlap when a previous browser connection drops but the
        # server keeps finishing the original request. Resolve the insert race as an update.
        raced = await model.get(object_id) if object_id is not None else None
        if raced is None and natural_key and payload.get(natural_key):
            raced = await model.find_one({natural_key: payload[natural_key]})
        if raced is None:
            raise
        changes = {field: getattr(validated, field) for field in payload if field in model.model_fields}
        if "deleted_at" in model.model_fields:
            changes["deleted_at"] = None
        await raced.set(changes)
        return str(raced.id), False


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
    service_map = await _retry_transient(
        lambda: _service_id_map(collections["services"]),
        context="Matching existing services for import preview",
    )
    work = [(name, model, collections[name]) for name, model in COLLECTIONS] + [("media", Media, media_records)]
    for name, model, records in work:
        rows: list[dict[str, Any]] = []
        totals = {"new": 0, "replace": 0, "unchanged": 0}
        no_id = 0
        for record in records:
            record = _remap(record, service_map) if name != "media" else record
            existing = await _retry_transient(
                lambda: _find_existing(model, record, NATURAL_KEYS.get(name)),
                context=f"Comparing {name} record in import preview",
            )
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
    current = await _retry_transient(_settings, context="Reading settings for import preview")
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


class ImportStepFailure(RuntimeError):
    """A section failed after zero or more idempotent record writes."""

    def __init__(
        self,
        section: str,
        label: str,
        completed: int,
        total: int,
        completed_sections: list[str],
        cause: Exception,
    ) -> None:
        super().__init__(f"Import failed in {section}")
        self.section = section
        self.label = label
        self.completed = completed
        self.total = total
        self.completed_sections = list(completed_sections)
        self.cause = cause


def _import_steps(
    collections: dict[str, list[dict[str, Any]]],
    media_records: list[dict[str, Any]],
    settings: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Small, stable progress plan shared by the stream and the admin loading screen."""
    steps: list[dict[str, Any]] = []
    if media_records:
        steps.append({"id": "media", "label": "Media images", "total": len(media_records)})
    for name, _model in COLLECTIONS:
        total = len(collections[name])
        if total:
            steps.append({"id": name, "label": SECTION_LABELS[name][1], "total": total})
    for group in PUBLIC_SETTING_GROUPS:
        values = settings.get(group)
        if isinstance(values, dict) and values:
            steps.append({"id": f"settings.{group}", "label": f"Settings · {SECTION_LABELS[f'settings.{group}'][1]}", "total": 1, "detail": f"{len(values)} values"})
    return steps


def _import_failure_event(failure: ImportStepFailure, request_id: str | None) -> dict[str, Any]:
    """Return useful, safe details without leaking database/storage exception internals."""
    cause = failure.cause
    kind = type(cause).__name__
    fields: dict[str, str] = {}
    if isinstance(cause, ValidationFailed):
        reason = cause.message
        fields = cause.fields or {}
    elif kind in {"DuplicateKeyError", "BulkWriteError"}:
        reason = "A record with the same unique ID, slug or key already exists. Check for duplicate entries in this section, then retry."
    elif kind in {"ValidationError", "DocumentValidationError"}:
        reason = "A record does not match the database schema. Check the field details and correct the source ZIP."
        errors = getattr(cause, "errors", None)
        if callable(errors):
            try:
                for item in errors()[:5]:
                    name = ".".join(str(part) for part in item.get("loc", ()) if part is not None) or "record"
                    fields[name] = str(item.get("msg") or "Invalid value")
            except Exception:
                pass
    elif problem := storage_problem(cause):
        reason = problem
    elif _is_transient_error(cause):
        reason = "A temporary database or storage connection failed after automatic retries. Check service connectivity, then retry."
    else:
        reason = "The database could not save this section. Ask the administrator to check server logs using the reference below."

    message = "Import stopped. Completed writes were kept; the same ZIP can be retried safely."
    return {
        "type": "failed",
        "section": failure.section,
        "label": failure.label,
        "completed": failure.completed,
        "total": failure.total,
        "completed_sections": failure.completed_sections,
        "message": message,
        "reason": reason,
        "fields": fields,
        "request_id": request_id,
        "retry_safe": True,
    }


async def import_archive(
    principal: Principal,
    data: bytes,
    ip_hash: str | None,
    *,
    on_progress: Callable[[dict[str, Any]], Awaitable[None]] | None = None,
    prepared: tuple[ZipFile, dict[str, list[dict[str, Any]]], list[dict[str, Any]], dict[str, dict[str, Any]]] | None = None,
) -> dict[str, Any]:
    """Apply a validated archive section-by-section.

    Each item is an independent upsert. Completed work remains committed if a later item fails;
    stable IDs make re-running the exact archive safe and prevent duplicate records. New media
    objects use deterministic keys and are retained when a database acknowledgement is uncertain;
    an old image is removed only after the database points at its replacement.
    """
    if prepared is None:
        archive = _validate_archive(data)
        try:
            collections, media_records, settings = _preflight_archive(archive)
        except Exception:
            archive.close()
            raise
    else:
        archive, collections, media_records, settings = prepared

    counts: dict[str, int] = {}
    created: dict[str, int] = {}
    missing_assets: list[str] = []
    completed_sections: list[str] = []
    archive_fingerprint = hashlib.sha256(data).hexdigest()
    media_imported = 0

    async def emit(event: dict[str, Any]) -> None:
        # A slow or disconnected progress client must never interrupt data writes.
        if on_progress is None:
            return
        try:
            await on_progress(event)
        except Exception:
            log.debug("Content import progress callback failed", exc_info=True)

    async def run_step(
        section: str,
        label: str,
        items: list[Any],
        handler: Callable[[Any, int], Awaitable[None]],
    ) -> int:
        total = len(items)
        if total == 0:
            return 0
        await emit({"type": "section_started", "section": section, "label": label, "total": total, "completed": 0})
        completed = 0
        for index, item in enumerate(items):
            try:
                await handler(item, index)
            except Exception as exc:
                raise ImportStepFailure(section, label, completed, total, completed_sections, exc) from exc
            completed += 1
            if total <= 25 or completed % PROGRESS_EVERY_RECORDS == 0 or completed == total:
                await emit({"type": "section_progress", "section": section, "label": label, "total": total, "completed": completed})
        completed_sections.append(section)
        await emit({"type": "section_completed", "section": section, "label": label, "total": total, "completed": completed})
        return completed

    try:
        # Media goes first so all following content records can resolve its references.
        async def import_media(record: dict[str, Any], _index: int) -> None:
            nonlocal media_imported
            asset = record.get("asset")
            if not asset:
                missing_assets.append(str(record.get("id", "unknown")))
                return
            raw_asset = archive.read(asset)
            detected = detect_image_type(raw_asset)
            if not detected:
                raise ValidationFailed("A media asset is not a supported image.", {"media": str(asset)})
            mime = detected[0]
            extension = mime.split("/")[-1]
            media_id = str(record["id"])
            asset_fingerprint = hashlib.sha256(raw_asset).hexdigest()[:20]
            # Retrying the same archive writes the same object key. If a database response is
            # lost after commit, keeping this object is safer than deleting a file that may now
            # be referenced by the media record.
            key = f"media/import-{media_id}-{asset_fingerprint}.{extension}"
            previous = (
                await _retry_transient(
                    lambda: Media.get(PydanticObjectId(media_id)),
                    context=f"Checking existing media image {media_id}",
                )
                if PydanticObjectId.is_valid(media_id)
                else None
            )
            await _retry_transient(
                lambda: get_storage().put(Bucket.PUBLIC, key, raw_asset, mime),
                context=f"Writing media image {media_id}",
            )
            payload = _record_payload(record)
            payload.update({"storage_key": key, "public_url": MEDIA_URL.format(media_id), "mime": mime, "size_bytes": len(raw_asset), "uploaded_by": None})
            size = _image_size(raw_asset, mime)
            if size:
                payload.update({"width": size[0], "height": size[1]})
            payload["id"] = media_id
            try:
                _, was_created = await _retry_transient(
                    lambda: _upsert_ex(Media, payload),
                    context=f"Saving media record {media_id}",
                )
            except Exception:
                # The database may have committed even if its acknowledgement was interrupted.
                # Keep the deterministic object; a retry reuses it and repairs the record link.
                log.warning("Media upsert outcome is uncertain; retaining retry-safe object %s", key, exc_info=True)
                raise
            created["media"] = created.get("media", 0) + was_created
            media_imported += 1
            # Delete the old blob only after the record points at its replacement.
            if previous is not None and previous.storage_key != key:
                try:
                    await get_storage().delete(Bucket.PUBLIC, previous.storage_key)
                except Exception:
                    log.warning("Could not remove replaced media object %s", previous.storage_key, exc_info=True)

        if media_records:
            await run_step("media", "Media images", media_records, import_media)
            counts["media"] = media_imported
        else:
            counts["media"] = 0
            created["media"] = 0

        service_map: dict[str, str] = {}
        for name, model in COLLECTIONS:
            records = collections[name]
            made = 0
            if name == "services" and records:
                await emit({
                    "type": "section_started",
                    "section": name,
                    "label": SECTION_LABELS[name][1],
                    "total": len(records),
                    "completed": 0,
                })
                try:
                    service_map = await _retry_transient(
                        lambda: _service_id_map(records),
                        context="Matching service records",
                    )
                except Exception as exc:
                    raise ImportStepFailure(name, SECTION_LABELS[name][1], 0, len(records), completed_sections, exc) from exc

            async def import_record(record: dict[str, Any], index: int, *, _name: str = name, _model: type[Any] = model) -> None:
                nonlocal made
                value = record
                if not value.get("id"):
                    # Deterministic per-archive IDs make a retry safe even for legacy records
                    # that omitted Mongo IDs and do not have a natural key.
                    stable = hashlib.sha256(f"{archive_fingerprint}:{_name}:{index}".encode("utf-8")).hexdigest()[:24]
                    value = {**value, "id": stable}
                if _name != "media":
                    value = _remap(value, service_map)
                _, was_created = await _retry_transient(
                    lambda: _upsert_ex(_model, value, NATURAL_KEYS.get(_name)),
                    context=f"Saving {_name} record {index + 1}",
                )
                made += was_created

            if records:
                await run_step(name, SECTION_LABELS[name][1], records, import_record)
            counts[name] = len(records)
            created[name] = made

        for group in PUBLIC_SETTING_GROUPS:
            changes = settings.get(group, {}) if isinstance(settings, dict) else {}
            if isinstance(changes, dict) and changes:
                async def import_settings(_item: Any, _index: int, *, _group: str = group, _changes: dict[str, Any] = changes) -> None:
                    await _retry_transient(
                        lambda: settings_service.patch_group(principal, _group, _changes, ip_hash),
                        context=f"Saving settings group {_group}",
                    )

                await run_step(f"settings.{group}", f"Settings · {SECTION_LABELS[f'settings.{group}'][1]}", [changes], import_settings)

        try:
            await audit.record(principal, "content.import", "content_archive", FORMAT, "Content archive", after=counts, ip_hash=ip_hash)
        except Exception:
            # The content write is already complete. Audit outages should not report a failed
            # import that tempts an administrator to repeat a completed operation unnecessarily.
            log.exception("Content archive imported but audit record could not be written")
        return {"counts": counts, "created": created, "missing_assets": missing_assets}
    finally:
        archive.close()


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
    try:
        return await import_archive(principal, data, hash_ip(client_ip(request)))
    except ImportStepFailure as failure:
        details = _import_failure_event(failure, getattr(request.state, "request_id", None))
        raise AppError("import_failed", details["message"] + " " + details["reason"], 500, details.get("fields")) from failure


@router.post("/import-stream")
async def import_content_stream(
    request: Request,
    principal: Principal = CanWrite,
    file: UploadFile = File(...),
) -> StreamingResponse:
    """Import with newline-delimited progress events, keeping the existing ZIP uploaded once."""
    data = await _read_upload(file)
    request_id = getattr(request.state, "request_id", None)
    ip_hash = hash_ip(client_ip(request))

    async def event_stream():
        queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()
        connected = True

        async def report(event: dict[str, Any]) -> None:
            if connected:
                await queue.put(event)

        async def run_import() -> None:
            archive: ZipFile | None = None
            try:
                # Validate in worker threads so the stream can keep sending heartbeats while a
                # large ZIP is inspected. No database writes happen during this phase.
                archive = await asyncio.to_thread(_validate_archive, data)
                collections, media_records, settings = await asyncio.to_thread(_preflight_archive, archive)
                steps = _import_steps(collections, media_records, settings)
                if connected:
                    await queue.put({"type": "plan", "sections": steps})
                result = await import_archive(
                    principal,
                    data,
                    ip_hash,
                    on_progress=report,
                    prepared=(archive, collections, media_records, settings),
                )
                if connected:
                    await queue.put({"type": "complete", "result": result})
            except ImportStepFailure as failure:
                log.exception("Content archive import failed in section %s request_id=%s", failure.section, request_id)
                if connected:
                    await queue.put(_import_failure_event(failure, request_id))
            except ValidationFailed as failure:
                if connected:
                    await queue.put({
                        "type": "failed",
                        "section": "preparation",
                        "label": "ZIP validation",
                        "completed": 0,
                        "total": 0,
                        "completed_sections": [],
                        "message": "The ZIP could not be prepared for import. No content was changed.",
                        "reason": failure.message,
                        "fields": failure.fields or {},
                        "request_id": request_id,
                        "retry_safe": False,
                    })
            except Exception:
                log.exception("Content archive import failed before a section completed request_id=%s", request_id)
                if connected:
                    await queue.put({
                        "type": "failed",
                        "section": "preparation",
                        "label": "Import preparation",
                        "completed": 0,
                        "total": 0,
                        "completed_sections": [],
                        "message": "The import could not be completed during preparation. No section was confirmed as complete.",
                        "reason": "The server encountered an unexpected database or archive error. Ask the administrator to check server logs using the reference below.",
                        "fields": {},
                        "request_id": request_id,
                        "retry_safe": True,
                    })
            finally:
                if archive is not None:
                    archive.close()
                if connected:
                    await queue.put(None)

        task = asyncio.create_task(run_import())
        yield (json.dumps({"type": "started", "phase": "validating", "sections": []}, ensure_ascii=False) + "\n").encode("utf-8")
        try:
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                except asyncio.TimeoutError:
                    # Keep reverse proxies and mobile networks from treating a long DB write
                    # or large image as a dead connection.
                    yield b'{"type":"heartbeat"}\n'
                    continue
                if event is None:
                    break
                yield (json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
        finally:
            # If a mobile connection drops mid-import, let the already-started server operation
            # finish. The same ZIP can safely be retried because record IDs are stable.
            connected = False
            if not task.done():
                log.info("Content import response disconnected; allowing import to finish request_id=%s", request_id)

    return StreamingResponse(
        event_stream(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


@router.post("/validate")
async def validate_content(file: UploadFile = File(...), _: Principal = CanWrite) -> dict[str, Any]:
    archive = _validate_archive(await _read_upload(file))
    try:
        manifest = _load_json(archive, "manifest.json", {})
        collections, media, _settings = await asyncio.to_thread(_preflight_archive, archive)
        counts = {name: len(records) for name, records in collections.items()}
        counts["media"] = len(media)
        missing_assets = [str(record.get("id", "unknown")) for record in media if not record.get("asset")]
        plan = await _build_plan(collections, media, _settings)
        return {"manifest": manifest, "counts": counts, "plan": plan, "settings_groups": sorted(_settings_in(archive)), "styles_included": "styles/theme.css" in archive.namelist(), "missing_assets": missing_assets, "storage_error": await _probe_media_storage() if any(record.get("asset") for record in media) else None, "archive_bytes": sum(i.file_size for i in archive.infolist())}
    finally:
        archive.close()
