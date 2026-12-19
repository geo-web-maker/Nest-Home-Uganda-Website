"""Upload validation for the media library (spec 7.6 and 9.6)."""

import httpx
import pytest

from app.core.storage import MAX_SIGNED_URL_SECONDS, Bucket, MemoryStorage
from app.modules.media import service
from app.modules.media.models import Media
from tests.conftest import auth, make_token

ADMIN = "/api/v1/admin/media"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 32
WEBP = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 32


def writer() -> dict[str, str]:
    return auth(make_token(["content:read", "media:write"]))


@pytest.mark.parametrize(
    ("data", "expected"),
    [
        (PNG, ("image/png", "png")),
        (JPEG, ("image/jpeg", "jpg")),
        (WEBP, ("image/webp", "webp")),
        (b"<svg xmlns='http://www.w3.org/2000/svg'></svg>", None),
        (b"%PDF-1.7", None),
        (b"MZ\x90\x00", None),
        (b"", None),
    ],
)
def test_type_comes_from_the_bytes(data: bytes, expected: tuple[str, str] | None) -> None:
    assert service.detect_image_type(data) == expected


async def test_a_file_that_is_not_an_image_is_rejected(client: httpx.AsyncClient) -> None:
    files = {"file": ("photo.jpg", b"<html><script>alert(1)</script></html>", "image/jpeg")}
    response = await client.post(ADMIN, files=files, headers=writer())
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"file": "wrong type"}


async def test_an_empty_file_is_rejected(client: httpx.AsyncClient) -> None:
    response = await client.post(
        ADMIN, files={"file": ("a.png", b"", "image/png")}, headers=writer()
    )
    assert response.status_code == 422


async def test_an_oversized_file_is_rejected(client: httpx.AsyncClient) -> None:
    big = PNG + b"\x00" * service.MAX_UPLOAD_BYTES
    response = await client.post(
        ADMIN, files={"file": ("a.png", big, "image/png")}, headers=writer()
    )
    assert response.status_code == 422
    assert response.json()["error"]["fields"] == {"file": "too large"}


async def test_a_valid_image_is_stored_with_server_side_metadata(
    mongo: object, client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: storage)
    # The client lies about the type and size. Neither is trusted.
    files = {"file": ("x.svg", PNG, "image/svg+xml")}
    response = await client.post(
        ADMIN, files=files, data={"alt_text_en": "A nurse"}, headers=writer()
    )
    assert response.status_code == 201
    item = response.json()
    assert item["mime"] == "image/png" and item["size_bytes"] == len(PNG)
    assert item["storage_key"].endswith(".png")
    assert item["public_url"] == f"/api/v1/public/media/{item['id']}"
    assert (Bucket.PUBLIC, item["storage_key"]) in storage.objects
    assert await Media.find().count() == 1

    image = await client.get(item["public_url"])
    assert image.status_code == 200
    assert image.content == PNG
    assert image.headers["content-type"] == "image/png"
    assert image.headers["x-content-type-options"] == "nosniff"


async def test_a_user_without_media_write_cannot_upload(client: httpx.AsyncClient) -> None:
    reader = auth(make_token(["content:read"]))
    response = await client.post(ADMIN, files={"file": ("a.png", PNG, "image/png")}, headers=reader)
    assert response.status_code == 403


async def test_a_png_header_is_accepted_and_the_file_name_is_never_used(
    mongo: object, client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: storage)
    files = {"file": ("../../etc/passwd.png", WEBP, "image/png")}
    response = await client.post(ADMIN, files=files, headers=writer())
    assert response.status_code == 201
    key = response.json()["storage_key"]
    assert key.startswith("media/") and key.endswith(".webp") and "passwd" not in key
    assert ".." not in key


async def test_a_failed_insert_removes_the_stored_object(
    mongo: object, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: storage)

    async def boom(self: Media) -> None:
        raise RuntimeError("db down")

    monkeypatch.setattr(Media, "insert", boom)
    principal = type("P", (), {"user_id": "x", "has": lambda self, s: True})()
    with pytest.raises(RuntimeError):
        await service.create(principal, PNG, {}, None)  # type: ignore[arg-type]
    assert storage.objects == {}


async def test_private_links_are_short_lived() -> None:
    storage = MemoryStorage()
    url = await storage.signed_url(Bucket.PRIVATE, "cv/a.pdf", 86400)
    assert url.endswith(f"expires={MAX_SIGNED_URL_SECONDS}")
    assert (await storage.signed_url(Bucket.PRIVATE, "cv/a.pdf", 60)).endswith("expires=60")


def _real_jpeg(width: int = 2400, height: int = 1600) -> bytes:
    from io import BytesIO

    from PIL import Image

    out = BytesIO()
    Image.effect_noise((width, height), 40).convert("RGB").save(out, format="JPEG", quality=92)
    return out.getvalue()


async def test_a_real_photo_is_served_as_a_small_webp_by_width(
    mongo: object, client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    storage = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: storage)
    original = _real_jpeg()
    response = await client.post(
        ADMIN, files={"file": ("p.jpg", original, "image/jpeg")}, headers=writer()
    )
    assert response.status_code == 201
    item = response.json()
    assert (item["width"], item["height"]) == (2400, 1600)
    assert sorted(item["variants"]) == ["1024", "1600", "320", "640"]

    thumb = await client.get(f"{item['public_url']}?w=300")
    assert thumb.status_code == 200
    assert thumb.headers["content-type"] == "image/webp"
    assert len(thumb.content) < len(original) / 10
    default = await client.get(item["public_url"])
    assert default.headers["content-type"] == "image/webp"
    assert len(default.content) < len(original)
    assert default.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert (await client.get(f"{item['public_url']}?w=5")).status_code == 422

    removed = await client.delete(f"{ADMIN}/{item['id']}", headers=writer())
    assert removed.status_code == 204
    assert storage.objects == {}


class _StubDoc:
    """A media record from before optimisation existed: original only, no copies."""

    id = "stub"
    mime = "image/jpeg"
    storage_key = "media/old.jpg"

    def __init__(self) -> None:
        self.variants: dict[str, str] = {}
        self.width: int | None = None
        self.height: int | None = None
        self.saved = 0

    async def save(self) -> None:
        self.saved += 1


async def test_an_old_upload_is_optimised_on_first_request_and_remembered(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    storage = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: storage)
    original = _real_jpeg(1800, 1200)
    await storage.put(Bucket.PUBLIC, "media/old.jpg", original, "image/jpeg")
    doc = _StubDoc()

    async def get(_: str) -> _StubDoc:
        return doc

    monkeypatch.setattr(service.repo, "get", get)
    data, mime = await service.public_image("stub", 320)
    assert mime == "image/webp" and len(data) < len(original) / 10
    assert doc.saved == 1 and sorted(doc.variants) == ["1024", "1600", "320", "640"]
    assert (doc.width, doc.height) == (1800, 1200)
    await service.public_image("stub", 640)
    assert doc.saved == 1  # not optimised twice


async def test_an_image_that_cannot_be_decoded_is_still_served_as_uploaded(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    storage = MemoryStorage()
    monkeypatch.setattr(service, "get_storage", lambda: storage)
    await storage.put(Bucket.PUBLIC, "media/old.jpg", JPEG, "image/jpeg")
    doc = _StubDoc()

    async def get(_: str) -> _StubDoc:
        return doc

    monkeypatch.setattr(service.repo, "get", get)
    assert await service.public_image("stub", 320) == (JPEG, "image/jpeg")
    assert doc.saved == 0
