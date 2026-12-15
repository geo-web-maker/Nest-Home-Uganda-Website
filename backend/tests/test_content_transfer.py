"""Content ZIP: sample archive, field guide, ID-preserving restore and typed updates.

Uses an in-memory Mongo double so these run without TEST_MONGODB_URI.
"""

import io
import json
from zipfile import ZipFile

import pytest
from beanie import init_beanie
from mongomock_motor import AsyncMongoMockClient

from app.modules import content_transfer as ct
from app.modules import content_transfer_sample as sample
from app.modules.faqs.models import Faq
from app.modules.jobs.models import Job
from app.modules.media.models import Media
from app.modules.services.models import Service
from app.modules.settings import service as settings_service


@pytest.fixture
async def beanie_db():
    database = AsyncMongoMockClient()["t"]
    original = database.list_collection_names

    async def list_collection_names(*args, **kwargs):  # mongomock-motor lacks beanie's kwargs
        kwargs.pop("authorizedCollections", None)
        kwargs.pop("nameOnly", None)
        return await original(*args, **kwargs)

    database.list_collection_names = list_collection_names
    models = [model for _, model in ct.COLLECTIONS] + [Media]
    await init_beanie(database=database, document_models=models, skip_indexes=True)
    yield
    # Leave Beanie uninitialised so tests that expect "no database" still see none.
    for model in models:
        model._document_settings = None


def _zip(data: bytes) -> ZipFile:
    return ZipFile(io.BytesIO(data))


async def test_sample_zip_opens_and_is_populated(beanie_db):
    archive = _zip(await ct.build_archive(sample=True))
    assert archive.testzip() is None
    names = set(archive.namelist())
    assert {"README.md", "manifest.json", "FIELD_GUIDE.md", "content/media.json", "settings/site.json"} <= names
    assert f"assets/media/{sample.MEDIA_ID}.png" in names
    for name, _ in ct.COLLECTIONS:
        assert json.loads(archive.read(f"content/{name}.json")), name


async def test_sample_passes_its_own_preflight(beanie_db):
    archive = ct._validate_archive(await ct.build_archive(sample=True))
    collections, media, settings = ct._preflight_archive(archive)
    assert len(collections["services"]) == 3 and len(media) == 2
    assert settings["about"]["mission"].startswith("SAMPLE")
    assert set(settings) == set(ct.PUBLIC_SETTING_GROUPS)


async def test_field_guide_covers_every_collection_and_group(beanie_db):
    guide = _zip(await ct.build_archive(sample=True)).read("FIELD_GUIDE.md").decode()
    for name, _ in ct.COLLECTIONS:
        assert f"content/{name}.json" in guide
    for group in ct.PUBLIC_SETTING_GROUPS:
        assert f"### {group}" in guide
    assert "mission" in guide and "overrides" in guide


async def test_legacy_archive_without_new_groups_is_accepted(beanie_db):
    raw = await ct.build_archive(sample=True)
    out = io.BytesIO()
    with _zip(raw) as src, ZipFile(out, "w") as dst:
        for info in src.infolist():
            body = src.read(info.filename)
            if info.filename == "manifest.json":
                manifest = json.loads(body)
                manifest["settings"] = list(ct.LEGACY_SETTING_GROUPS)
                body = json.dumps(manifest).encode()
            if info.filename == "settings/site.json":
                full = json.loads(body)
                body = json.dumps({g: full[g] for g in ct.LEGACY_SETTING_GROUPS}).encode()
            dst.writestr(info.filename, body)
    ct._preflight_archive(ct._validate_archive(out.getvalue()))


async def test_restore_into_empty_db_keeps_ids_and_links(beanie_db):
    records = sample.sample_collections()
    for record in records["services"]:
        await ct._upsert(Service, record)
    await ct._upsert(Faq, {**records["faqs"][0], "id": "64b0000000000000000000f1"})
    svc = await Service.get(sample.SVC_ID)
    assert svc is not None and [str(i) for i in svc.related] == [sample.SVC_REL_ID, sample.SVC_3_ID]
    faq = await Faq.get("64b0000000000000000000f1")
    assert str(faq.service_id) == sample.SVC_ID


async def test_update_stores_typed_values_not_json_strings(beanie_db):
    job = sample.sample_collections()["careers"][0] | {"id": "64b0000000000000000000c1"}
    await ct._upsert(Job, job)
    await ct._upsert(Job, job | {"location": "Entebbe", "closed_at": "2031-01-01T00:00:00Z"})
    stored = await Job.get("64b0000000000000000000c1")
    assert stored.location == "Entebbe"
    assert stored.closed_at is not None and stored.closed_at.year == 2031
    raw = await Job.get_pymongo_collection().find_one({"location": "Entebbe"})
    assert not isinstance(raw["closed_at"], str)


async def test_about_and_text_defaults_and_validation():
    from app.core.errors import ValidationFailed

    defaults = settings_service.setting_defaults()
    assert defaults["about.mission"] == "" and defaults["about.values"] == []
    assert defaults["text.overrides"] == {}
    settings_service._check_about_and_text({"about.values": [{"title": "A", "text": "b"}]})
    with pytest.raises(ValidationFailed):
        settings_service._check_about_and_text({"about.values": [{"title": "A", "extra": "x"}]})
    with pytest.raises(ValidationFailed):
        settings_service._check_about_and_text({"text.overrides": {"bad key!": "x"}})
    with pytest.raises(ValidationFailed):
        settings_service._check_about_and_text({"text.overrides": {"site.nope.nothing": "x"}})
    settings_service._check_about_and_text({"text.overrides": {"site.about.title": "New"}})
    assert "site.about.title" in settings_service.text_registry()
    with pytest.raises(ValidationFailed):
        settings_service._check_about_and_text({"about.mission": "x" * 2001})


async def test_selective_export_contains_only_chosen_sections(beanie_db):
    raw = await ct.build_archive(sample=True, sections={"services", "settings.theme", "styles"})
    archive = _zip(raw)
    names = set(archive.namelist())
    assert "content/services.json" in names and "content/team.json" not in names
    assert "styles/theme.css" in names and "styles/TEXT_STYLES.md" in names
    assert set(json.loads(archive.read("settings/site.json"))) == {"theme"}
    assert json.loads(archive.read("manifest.json"))["sections"] == ["services", "settings.theme", "styles"]
    # A partial archive still passes the importer's own checks.
    ct._preflight_archive(ct._validate_archive(raw))


async def test_unknown_section_is_refused(beanie_db):
    from app.core.errors import ValidationFailed

    with pytest.raises(ValidationFailed):
        await ct.build_archive(sections={"nope"})


async def test_sections_listing_has_groups_and_counts(beanie_db):
    sections = await ct.list_sections()
    ids = {row["id"] for row in sections}
    assert {"services", "pages", "media", "settings.about", "styles"} <= ids
    assert {row["group"] for row in sections} == {"Content", "Media", "Site settings", "Styling"}


async def test_page_body_is_sanitised_on_import(beanie_db):
    from app.modules.pages.models import ContentPage

    await ct._upsert(
        ContentPage,
        {"key": "privacy", "title": {"en": "P"}, "body": {"en": '<p onclick="x()">Hi<script>bad()</script></p><a href="javascript:x">l</a>'}},
    )
    page = await ContentPage.find_one({"key": "privacy"})
    assert page.body["en"] == "<p>Hi</p><a>l</a>"


def test_rich_text_keeps_plain_text_and_allowed_styles():
    from app.core.rich_text import sanitize_rich_text

    assert sanitize_rich_text("Plain & simple\n\nTwo") == "Plain & simple\n\nTwo"
    out = sanitize_rich_text('<p style="color:#0B2E2A;text-align:center;position:fixed">x</p><img src=x onerror=y>')
    assert out == '<p style="color: #0B2E2A; text-align: center">x</p>'


async def test_archive_with_folder_entries_is_accepted(beanie_db):
    """Archives re-zipped by hand include folder entries such as ``content/``; they must import."""
    source = _zip(await ct.build_archive(sample=True))
    output = io.BytesIO()
    with ZipFile(output, "w") as rebuilt:
        for folder in ("assets/", "assets/media/", "content/", "settings/", "styles/"):
            rebuilt.writestr(folder, b"")
        for name in source.namelist():
            rebuilt.writestr(name, source.read(name))
    archive = ct._validate_archive(output.getvalue())
    collections, media, _ = ct._preflight_archive(archive)
    assert len(collections["services"]) == 3 and len(media) == 2


def test_unsafe_folder_entry_is_still_refused():
    output = io.BytesIO()
    with ZipFile(output, "w") as rebuilt:
        rebuilt.writestr("../evil/", b"")
    with pytest.raises(ct.ValidationFailed):
        ct._validate_archive(output.getvalue())


async def test_import_matches_existing_slug_when_ids_differ(beanie_db):
    """A live service with the same slug but another ID is updated, not duplicated (unique slug)."""
    live = Service(slug="sample-elder-care", name={"en": "Live name"}, published=True)
    await live.insert()
    records = sample.sample_collections()
    mapping = await ct._service_id_map(records["services"])
    assert mapping == {sample.SVC_ID: str(live.id)}
    for record in records["services"]:
        await ct._upsert(Service, ct._remap(record, mapping), "slug")
    assert await Service.find({"slug": "sample-elder-care"}).count() == 1
    updated = await Service.get(live.id)
    assert updated.name["en"] == "Sample: Elder care"
    other = await Service.get(sample.SVC_REL_ID)
    assert [str(i) for i in other.related] == [str(live.id)]


async def test_plan_reports_new_replace_and_unchanged(beanie_db):
    live = Service(slug="sample-elder-care", name={"en": "Live name"}, published=True)
    await live.insert()
    archive = ct._validate_archive(await ct.build_archive(sample=True))
    collections, media, settings = ct._preflight_archive(archive)
    plan = await ct._build_plan(collections, media, settings)
    services = next(s for s in plan["sections"] if s["section"] == "services")
    assert (services["new"], services["replace"], services["unchanged"]) == (2, 1, 0)
    replaced = next(r for r in services["rows"] if r["action"] == "replace")
    assert "name" in {c["field"] for c in replaced["changes"]}
    assert plan["deletes"] == 0 and plan["totals"]["new"] > 0
    # Planning is read-only: nothing was written.
    assert await Service.find({}).count() == 1


async def test_second_import_of_same_archive_is_all_unchanged(beanie_db):
    archive = ct._validate_archive(await ct.build_archive(sample=True))
    collections, media, _ = ct._preflight_archive(archive)
    for name, model in ct.COLLECTIONS:
        for record in collections[name]:
            await ct._upsert(model, record, ct.NATURAL_KEYS.get(name))
    plan = await ct._build_plan(collections, [], {})
    keyed = [s for s in plan["sections"] if s["section"] in {"services", "pricing", "articles", "pages"}]
    assert all(s["new"] == 0 for s in keyed)
    # Records with no ID and no slug/key cannot be matched, so they are flagged as duplicate risks.
    assert next(s for s in plan["sections"] if s["section"] == "team")["no_id"] == 3
