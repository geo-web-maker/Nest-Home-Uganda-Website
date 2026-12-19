# Same-origin API on Cloudflare (bhcug.com/api/*)

Why: when the site called the backend on a second hostname (for example onrender.com), some clients'
networks, DNS or blockers dropped that call and saw the N1 screen, while the page itself loaded.
Now the browser only talks to `bhcug.com`. A Worker (`frontend/worker/index.js`) forwards `/api/*`.

## Deploy
1. `frontend/wrangler.jsonc`: set `vars.BACKEND_URL` to the backend base including its mount prefix
   (currently `https://multi-site-hosting.onrender.com/nest`, no trailing slash). Keep the dashboard variable
   `BACKEND_URL` set to the same value, or the next deploy from this file overwrites it.
2. Build variable `VITE_API_URL` must be EMPTY (set it to nothing, or delete it). Rebuild the frontend.
3. Deploy with `wrangler deploy` (or your Cloudflare Git build). Make sure bhcug.com is attached to this Worker as a custom domain.
4. Cloudflare dashboard: cache rule "Bypass cache" for `/api/*`, `/a/*`, `/agreement/*`; purge cache once. (The Worker's own image cache uses the Workers Cache API, which this rule does not affect. Do not add a WAF challenge for `/api/v1/public/media/*`.)
5. If a WAF or bot rule is active, do not challenge `/api/*` (a challenge cannot be solved by an API call).

## What the Worker does
- Forwards method, headers and body; passes the real client IP in `cf-connecting-ip` / `x-forwarded-for` so rate limits stay per client.
- Retries GET/HEAD up to 3 times when the backend is asleep or restarting. POST is never retried.
- If the backend cannot be reached it answers a JSON 503 (`upstream_unreachable`), so the client sees
  "Something went wrong on our side" (N3), not a misleading connection message.
- Removes the backend's mount prefix and Domain from `Set-Cookie`, so login and agreement session cookies work on bhcug.com.
- Marks every API response `Cache-Control: no-store`, except public images (`GET /api/v1/public/media/<id>`, with or without `?w=<pixels>`), which are cached for one year in the browser and in the Cloudflare edge cache (Workers Cache API). Image ids never change. To remove a deleted image from the edge at once, purge its URL in Cloudflare.

## Admin and nurse apps use the same Worker

Each Cloudflare site has its own copy, so a site works even if another is redeployed:

| App | Host | Worker | Config |
| --- | --- | --- | --- |
| Public site | `bhcug.com` | `frontend/worker/index.js` | `frontend/wrangler.jsonc` |
| Public site (thread) | `bhcug.com` | `frontend-thread/worker/index.js` | `frontend-thread/wrangler.jsonc` |
| Admin | `admin.bhcug.com` | `admin/worker/index.js` | `admin/wrangler.jsonc` |
| Nurse | `nurse.bhcug.com` | `nurse/worker/index.js` | `nurse/wrangler.jsonc` |

The code is identical in all four except the comments. `scripts/__tests__/api-proxy-workers.test.mjs` fails if one drifts, or if a `BACKEND_URL` differs. Change the proxy in one place, then copy it to the others.

Nurse specifics:

- **Web build:** leave `VITE_API_URL` empty (see `nurse/.env.production.example`). The nurse client already treats an empty value as same-origin.
- **Android and web-bundle builds:** keep `VITE_API_URL` set to the backend. There is no Worker in front of an APK. Do not clear the GitHub variable.
- **Service worker:** `nurse/vite.config.ts` denies `/api/`, `/assets/`, `/sw.js` and the manifest from the app-shell fallback, as admin's `sw.ts` does. Without it, opening an attachment or form PDF in a tab would show the app instead of the file.
- **Domain:** `nurse.bhcug.com` must be attached to the nurse Worker as a custom domain (dashboard), as for the public site. `nurse/wrangler.jsonc` has no `routes` entry, so deploying it does not change how the domain is attached.
- **Vercel:** a Vercel deployment cannot run the Worker. If nurse is served from Vercel, add a rewrite from `/api/(.*)` to the backend instead, or deploy to Cloudflare.

## Backend settings
CORS is no longer needed for the website (same origin). Cookies can stay `Secure`; `SameSite=Lax` is enough.

## Check
Open `https://bhcug.com/api/v1/health` (or any public API path). It should answer from the backend.
