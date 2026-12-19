"""Image optimisation for the public media library.

Uploads are kept as sent, but visitors are served small WebP copies ("variants") so a thumbnail
does not download a 5 MB phone photo. This matters most on slow or metered connections.

Pure functions: no database and no storage. The service decides where the bytes go.
"""

from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps

# Widths in CSS pixels of the copies we make. Thumbnails use 320 and 640, cards and portraits 640
# and 1024, full-width heroes 1024 and 1600. A copy is never made wider than the original.
VARIANT_WIDTHS: tuple[int, ...] = (320, 640, 1024, 1600)
WEBP_QUALITY = 76
# Refuse to decode absurd images (decompression bombs). 40 megapixels is a large camera photo.
MAX_PIXELS = 40_000_000

Image.MAX_IMAGE_PIXELS = MAX_PIXELS


@dataclass(frozen=True)
class Optimised:
    width: int  # of the original after rotating it upright
    height: int
    variants: dict[int, bytes]  # width -> WebP bytes


def _plain_mode(image: Image.Image) -> Image.Image:
    """WebP takes RGB and RGBA. Palette, grey, CMYK and similar are converted."""
    if image.mode in {"RGB", "RGBA"}:
        return image
    has_alpha = image.mode in {"LA", "PA"} or "transparency" in image.info
    return image.convert("RGBA" if has_alpha else "RGB")


def _widths_for(original_width: int) -> list[int]:
    widths = [w for w in VARIANT_WIDTHS if w < original_width]
    # Always keep one copy at (or just under) the original so the largest request is served small.
    widths.append(min(original_width, VARIANT_WIDTHS[-1]))
    return sorted(set(widths))


def make_variants(data: bytes) -> Optimised | None:
    """Return upright WebP copies with all metadata (GPS, camera, owner) removed.

    Returns None when the bytes cannot be decoded. The caller then keeps only the original.
    """
    try:
        with Image.open(BytesIO(data)) as opened:
            opened.load()
            image = _plain_mode(ImageOps.exif_transpose(opened))
    except Exception:  # noqa: BLE001 - any decoder failure means "serve the original"
        return None
    width, height = image.size
    if width < 1 or height < 1:
        return None
    variants: dict[int, bytes] = {}
    for target in _widths_for(width):
        copy = (
            image
            if target == width
            else image.resize(
                (target, max(1, round(height * target / width))), Image.Resampling.LANCZOS
            )
        )
        out = BytesIO()
        copy.save(out, format="WEBP", quality=WEBP_QUALITY, method=4)
        variants[target] = out.getvalue()
    return Optimised(width=width, height=height, variants=variants)


def pick_width(available: list[int], wanted: int | None) -> int | None:
    """Smallest copy that is at least as wide as asked; the widest when none is."""
    if not available:
        return None
    ordered = sorted(available)
    if wanted is None:
        return ordered[-1]
    return next((w for w in ordered if w >= wanted), ordered[-1])
