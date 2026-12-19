"""Image optimisation: small WebP copies, upright, metadata removed, never upscaled."""

from io import BytesIO

from PIL import Image

from app.modules.media import optimize


def _jpeg(width: int, height: int, orientation: int | None = None) -> bytes:
    image = Image.new("RGB", (width, height), (30, 120, 90))
    out = BytesIO()
    exif = Image.Exif()
    if orientation:
        exif[274] = orientation  # Orientation
    exif[315] = "Secret Photographer"  # Artist
    image.save(out, format="JPEG", exif=exif)
    return out.getvalue()


def test_a_large_photo_gets_every_width_and_each_copy_is_smaller_than_the_original() -> None:
    original = _jpeg(3000, 2000)
    result = optimize.make_variants(original)
    assert result is not None
    assert (result.width, result.height) == (3000, 2000)
    assert sorted(result.variants) == [320, 640, 1024, 1600]
    for width, blob in result.variants.items():
        with Image.open(BytesIO(blob)) as copy:
            assert copy.format == "WEBP"
            assert copy.width == width
        assert len(blob) < len(original)


def test_a_small_image_is_never_enlarged() -> None:
    result = optimize.make_variants(_jpeg(400, 300))
    assert result is not None
    assert sorted(result.variants) == [320, 400]


def test_a_rotated_phone_photo_is_stored_upright_without_metadata() -> None:
    result = optimize.make_variants(_jpeg(1200, 800, orientation=6))  # needs 90 degree turn
    assert result is not None
    assert (result.width, result.height) == (800, 1200)
    with Image.open(BytesIO(result.variants[800])) as copy:
        assert copy.size == (800, 1200)
        assert not copy.getexif()
        assert b"Secret Photographer" not in result.variants[800]


def test_png_with_transparency_keeps_it() -> None:
    out = BytesIO()
    Image.new("RGBA", (700, 700), (0, 0, 0, 0)).save(out, format="PNG")
    result = optimize.make_variants(out.getvalue())
    assert result is not None
    with Image.open(BytesIO(result.variants[640])) as copy:
        assert copy.mode == "RGBA"


def test_bytes_that_are_not_a_real_image_return_none() -> None:
    assert optimize.make_variants(b"\xff\xd8\xff\xe0" + b"\x00" * 32) is None
    assert optimize.make_variants(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32) is None


def test_an_image_over_the_pixel_limit_is_refused() -> None:
    out = BytesIO()
    Image.new("1", (9000, 9000)).save(out, format="PNG")  # 81 megapixels, tiny file
    assert optimize.make_variants(out.getvalue()) is None


def test_the_smallest_copy_that_is_wide_enough_is_chosen() -> None:
    have = [320, 640, 1024, 1600]
    assert optimize.pick_width(have, 300) == 320
    assert optimize.pick_width(have, 321) == 640
    assert optimize.pick_width(have, 5000) == 1600
    assert optimize.pick_width(have, None) == 1600
    assert optimize.pick_width([], 640) is None
