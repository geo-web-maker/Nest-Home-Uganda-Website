# Image optimisation (low-data delivery)

Added 2026-12-19. Goal: a visitor on a slow or metered connection should never download a phone photo to fill a 150 px thumbnail.

## How it works

1. **Upload** (`POST /api/v1/admin/media`, unchanged for the admin). The original is stored as before (JPG, PNG or WebP, up to 10 MB). The server also makes WebP copies at 320, 640, 1024 and 1600 px wide. A copy is never wider than the original. Copies are turned upright and lose all metadata (GPS, camera, owner). The record gets `width`, `height` and `variants` (`{"640": "media/<id>-640.webp", ...}`).
2. **Serve** (`GET /api/v1/public/media/<id>?w=<pixels>`). Returns the smallest copy that is at least `w` wide, or the widest copy when `w` is missing or larger than any copy. Without `w` the page gets the 1600 px WebP, not the original. `w` must be 16 to 4000. The response is `image/webp` with a one-year `immutable` cache header.
3. **Old uploads** are optimised on their first public request, once, and remembered. No migration is needed. If an image cannot be decoded (or is over 40 megapixels) it is served as uploaded, as before.
4. **Delete** removes the original and every copy.
5. **Cache.** The Cloudflare Worker caches `/api/v1/public/media/<id>` and `?w=<2 to 4 digits>` in the browser and at the edge for a year. Any other query string is not cached.
6. **Frontend.** `frontend-thread/src/lib/media.ts` builds `?w=` URLs and `srcset`. Thumbnails (service cards, service stack) ask for 320 to 640 px, team portraits 640 px, heroes 1024 px and up. Images that are not uploads (files under `/images/`, outside links) are left alone.

`MediaPublic.variants` now returns width to URL (`{"640": "/api/v1/public/media/<id>?w=640"}`), not storage keys.

## Where the code is

| Part | File (backend copy) |
| --- | --- |
| Resize, WebP, upright, strip metadata | `backend/app/modules/media/optimize.py` |
| Store copies, serve by width, backfill, delete | `backend/app/modules/media/service.py` |
| `?w=` parameter | `backend/app/modules/media/router.py` |
| Tests | `backend/tests/test_media_optimize.py`, `test_media_upload.py` |

The same files exist in Multi-Site-Hosting under `projects/nest/` (imports use `projects.nest.`). Change both, then run `python scripts/check_nest_sync.py <Nest>/backend/app projects/nest`.

## Settings you can change

In `optimize.py`: `VARIANT_WIDTHS`, `WEBP_QUALITY` (76), `MAX_PIXELS` (40 million). If you change the widths, change `MEDIA_WIDTHS` in `frontend-thread/src/lib/media.ts` too. Old images keep their old copies; delete the record's `variants` in MongoDB to have an image rebuilt on its next request.

## Dependency

`pillow==12.2.0` (`backend/pyproject.toml`, `backend/requirements.lock`, Multi-Site `requirements.txt`). It was already installed indirectly through WeasyPrint and qrcode; it is now pinned because the code imports it directly.

## Limits to know

- The first request for an old image does the resizing, so that one request is slow. Later ones are cached.
- A corrupt old image is retried on every uncached request, because nothing records the failure. The edge cache only stores successful answers, and a bad image is still served as uploaded.
- Animated images keep their first frame in the copies. The original is still stored.
- Only the media library is optimised. Hero images set as plain URLs in settings are used as given.

## Checked and not checked

Checked: the optimiser (7 tests), upload-to-serve logic and backfill using in-memory storage (no database), ruff. NOT RUN: the three MongoDB-backed media tests (no `TEST_MONGODB_URI` here), a real Backblaze/S3 round trip, a Render deploy, and timing on a real phone.
