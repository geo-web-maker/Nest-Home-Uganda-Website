# frontend-thread: the public website

`frontend-thread/` is the public website at bhcug.com. It replaced `frontend/` as the site visitors see. Both apps talk to the same backend API, so no backend or database change was needed to switch.

Last reviewed: 2026-12-19.

## What "phased out" means for `frontend/`

`frontend/` is no longer served to the public. It is NOT yet safe to delete, because other things still depend on it:

| Still depends on `frontend/` | Detail | Fix before deleting |
| --- | --- | --- |
| Admin shared code | `admin/src/_shared` is copied from `frontend/src` by `node scripts/sync-admin-shared.mjs`. Edit `frontend/src`, never `_shared`. | Move the shared source into its own folder (for example `shared/ui`), point the script at it |
| CI | `.github/workflows/ci.yml` builds, lints and tests `frontend/` only. `frontend-thread/` has no CI job. | Add a `frontend-thread` job (same steps as `frontend`), then drop the old one |
| `npm run check:verbatim` in `frontend-thread` | Compares against `../frontend/src` and runs `../tooling/check-verbatim.mjs`. That `tooling/` folder is not in the repo, so the script fails today. | Remove the script or restore the tooling |
| Worker test | `scripts/__tests__/api-proxy-workers.test.mjs` lists `frontend` as one of four apps. | Update `APPS` when `frontend/` goes |

Until those are done: new public-site work goes in `frontend-thread/`. Touch `frontend/src` only for code that is shared with admin.

## Run and check

```sh
cd frontend-thread
npm ci
npm run dev          # http://localhost:5174
npm run lint && npm run typecheck && npm run test
npm run build        # pre-renders with vite-react-ssg
```

Node 22.22.2 or newer. Exact pinned versions only (no `^`). `package-lock.json` is the lockfile CI should use. `pnpm-lock.yaml` is also in the folder and must be regenerated whenever dependencies change (it is stale after the `dompurify` addition on 2026-12-19).

## Where things are

| I want to change | Look in |
| --- | --- |
| A public page | `src/features/public/<page>/` (page, CSS module, test, route in `index.ts`) |
| Page chrome (header, footer, hero, CTA band) | `src/components/site/` |
| The service card stack and thread decorations | `src/components/thread/` |
| Buttons, fields, rich text | `src/components/ui/` |
| Colours, spacing, fonts | `src/design/tokens.css` |
| Visitor-facing text | `src/locales/en/site.ts` and `common.ts` |
| API calls | `src/lib/api/client.ts` and `src/lib/queries/` |
| The `/api/*` proxy | `worker/index.js` and `wrangler.jsonc` (see below) |

## Editable page content (About, Privacy)

Pages such as `about_story` and `about_credentials` come from `GET /api/v1/public/pages/<key>`. Rules that matter:

- A page that is missing or not published returns 404. The About page treats 404 as "nothing to show": the story and credentials blocks are hidden (the page still has the hero, promise, team and call sections). Only a real failure (network, 5xx) shows "We could not load this information just now" with a retry button.
- `body` is HTML from the admin editor (already sanitised by the server). Render it with `components/ui/RichText`, which sanitises again with DOMPurify. Do not split it on blank lines and print it as text: visitors would see the tags.
- To make the About page show text: in Admin, Content, Pages, create or publish `about_story` and `about_credentials`. The backend seed does not create them, and the sample content in `content_transfer_sample.py` creates them unpublished.

## Images and low-data delivery

Uploaded images are served by the API at `/api/v1/public/media/<id>`. Since 2026-12-19 the backend makes small WebP copies on upload (and for old images on first request), and the frontend asks for the width it needs with `?w=`. Full description, limits and settings: [`MEDIA_OPTIMISATION.md`](MEDIA_OPTIMISATION.md).

Rules for frontend work:

- Any image whose URL may be an upload goes through `src/lib/media.ts`: `mediaSrc(url, width)` for `src` and `mediaSrcSet(url)` with an accurate `sizes` for responsive slots. A wrong `sizes` makes the browser download a bigger copy than needed.
- Keep `loading="lazy"` below the fold. Do not lazy-load the hero.
- The Worker caches `GET /api/v1/public/media/<id>` and `?w=` for a year. Nothing else under `/api/*` is cached.
- The four photos in `public/images/services/` are 14 to 19 KB each and are matched by service number in `servicePhotos.ts`. `service.hero_image_url` wins when set.

Why thumbnails were slow before: uploads were stored and served at full size (up to 10 MB), and the Worker forced `no-store` on them, so nothing was cached and every visit repeated browser, Worker, Render (maybe asleep), MongoDB, Backblaze.

## The `/api/*` Worker

`worker/index.js` is identical in `frontend/`, `frontend-thread/`, `admin/` and `nurse/`. `scripts/__tests__/api-proxy-workers.test.mjs` fails if they differ. Change one, copy to all four, run `node --test scripts/__tests__/api-proxy-workers.test.mjs`. Details in `docs/CLOUDFLARE_API_PROXY.md`.

## About page layout

Order: hero; story with the credentials card beside it (stacked on a phone, credentials second); "What we stand for"; team band with the "View our team" button; call band. A visitor deciding whether to trust a nurse in their home sees who we are and our registration first. If only one of story or credentials is published the other hides and the block takes the full width.

## Known gaps (2026-12-19)

- `README.md` in this folder links to `docs/THREAD_REDESIGN.md` and `docs/THREAD_T1-T14_IMPLEMENTATION_REPORT.md`. Neither file is in the repo. This page replaces them for day-to-day use.
- No CI job for this folder (see table above).
- Browser, Playwright and real-API checks are NOT RUN in this environment.
