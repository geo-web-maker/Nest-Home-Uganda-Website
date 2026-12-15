# Environment variables for the Nurse Module

Values are owner-supplied at deployment time. Never commit secrets or production `.env` files. Names below are a working inventory; keep it synchronized with `Settings`, `.env.example`, and deployment secrets as each work order lands. Nest's Pydantic settings model uses `env_prefix="NEST_"`: backend service variables need the `NEST_` prefix unless a field explicitly documents an alias. GitHub Actions workflow secrets use the unprefixed names documented separately below.

## Existing application

| Variable | Purpose |
| --- | --- |
| `NEST_MONGODB_URI` | Existing primary MongoDB connection string. |
| `NEST_MONGODB_DB` | Existing primary database name. |
| `NEST_SECRET_KEY` | JWT signing secret. |
| `NEST_GITHUB_REPO`, `NEST_GITHUB_TOKEN`, `NEST_GITHUB_BRANCH` | Optional. Lets the Admin app's App releases page start release builds and lets Backup and hosting health inspect/dispatch `backup.yml`. Repo is `owner/name`; use a fine-grained token scoped to that repository with Contents: write, Actions: write, Secrets: read and Variables: read. The status page only reads secret/variable names; GitHub never returns secret values. Branch defaults to `main`. |
| `NEST_RELEASE_PUBLISH_KEY` | Optional. Random string of at least 32 characters that lets CI publish app releases through `POST /api/v1/app-bundles/releases` (header `X-Release-Key`) and nothing else. Empty disables the route (404). Generate with `openssl rand -hex 32`. Must match the GitHub secret `RELEASE_PUBLISH_KEY`. |
| `VITE_API_URL` | Leave EMPTY for the public website: Cloudflare proxies `/api/*` (see docs/CLOUDFLARE_API_PROXY.md). Backend base URL used by the Admin, Nurse and native builds. For Multi-Site Hosting, use `https://<hoster-domain>/nest` (no trailing slash), because the clients append `/api/v1`. |
| `VITE_ADMIN_URL` | Public frontend build-time base origin for the staff-login link; production value is `https://admin.bhcug.com`. |
| `VITE_SITE_URL` | Public site origin (canonical and og:url). Set to the new domain; no domain is hardcoded. |
| `NEST_FRONTEND_URL` | Public site origin used for public-facing links; also the fallback for `NEST_ADMIN_URL` when the latter is empty. |
| `NEST_ADMIN_URL` | Standalone admin origin (`https://admin.bhcug.com`). Used for staff set-password, SOS, alert and agreement links. Defaults to `NEST_FRONTEND_URL` when unset/empty. |
| `NEST_NURSE_FRONTEND_URL` / `NURSE_FRONTEND_URL` | Standalone nurse PWA origin (`https://nurse.bhcug.com`). Both names are accepted; `/auth/app-access` and cross-app switching use it. `NEST_ADMIN_URL` / `ADMIN_URL` are likewise accepted for the admin origin. |
| `NEST_HANDOFF_ENABLED` | Cross-app one-time sign-in kill switch (default `true`). Set `false` to make handoff issue/redeem return 404 while leaving normal password sign-in available. |
| `NEST_HANDOFF_CODE_SECONDS` | One-time handoff expiry in seconds (default `60`; allowed range 15–120). |
| `NEST_ANDROID_PACKAGE_ADMIN`, `NEST_ANDROID_PACKAGE_NURSE` | Android package IDs used by the native cross-app launcher; defaults are `ug.nesthomecare.admin` and `ug.nesthomecare.nurse`. Keep these aligned with the APK application IDs. |
| `VITE_ADMIN_APP_URL`, `VITE_NURSE_APP_URL` | Build-time configured origins for the admin and nurse PWAs. Used for the public login-screen relay and validated against `/auth/app-access`; never accept a return URL from the browser query string. |
| `VITE_SHOW_PULL_SSO` | Optional build-time `true` flag to show the “Continue with the other app” PKCE sign-in action even before the browser has stored a dual-access hint. Defaults to hidden. |
| `NEST_SITE_REBUILD_HOOK_URL` | Optional Cloudflare Pages or Vercel deploy hook URL. The backend POSTs to it after an admin edits public content so the pre-rendered pages are rebuilt. Secret; empty disables it. |
| `NEST_SITE_REBUILD_DEBOUNCE_SECONDS` | Quiet time after the last public edit before the hook is called (default 300). Several edits in that window cause one build. |
| `NEST_BUSINESS_EMAIL` | Default public contact email (seeds `business.email`). Set to an address on the new domain; editable later in admin Settings. |
| `NEST_S3_ENDPOINT`, `NEST_S3_REGION`, `NEST_S3_BUCKET_PUBLIC`, `NEST_S3_BUCKET_PRIVATE`, `NEST_S3_KEY`, `NEST_S3_SECRET` | Existing S3-compatible object storage. |
| `NEST_S3_BUCKET_MAIL` | Dedicated private R2 bucket for mail attachments and raw inbound messages. |
| `NEST_PG_URL` | Required Neon Postgres pooled URL for the mail data plane; keep `sslmode=require`. |
| `NEST_MAIL_MIGRATIONS_REQUIRED` | When `true`, a configured mail database must connect and apply pending SQL migrations before the API starts; recommended for production deployments with mail enabled. Defaults to `false`. |
| `NEST_MAIL_SECRET_KEY` | Required encryption key for secrets stored in `mail_settings`; environment-only and never commit it. |
| `NEST_MAIL_DOMAIN` | Optional bootstrap fallback for the mail root domain; saved settings take precedence. |
| `NEST_MAIL_PROVIDER` | Optional bootstrap fallback for `console`, `resend` or `brevo` (default `console`). |
| `NEST_MAIL_API_KEY` | Optional bootstrap provider API key; secret and write-only when shown in settings. |
| `NEST_MAIL_PROVIDER_WEBHOOK_SECRET` | Optional bootstrap Resend Svix/Brevo webhook signing secret; stored encrypted if saved in settings. |
| `NEST_MAIL_INBOUND_WEBHOOK_SECRET` | Optional bootstrap HMAC secret shared with the Cloudflare Email Worker; stored encrypted if saved in settings. |
| `MAIL_BACKUP_ATTACHMENTS_BUCKET` | Second B2 bucket for the owner-run mail attachment mirror. |

## Nurse/care configuration

All settings must be added to the Pydantic settings model and `.env.example` with an empty secret value or documented default. Care thresholds and user-facing text are configurable; do not hard-code customer legal or clinical wording.

| Variable | Purpose |
| --- | --- |
| `NEST_CARE_MONGODB_URI` | Optional separate connection string for the second external care database, if the deployment keeps the care data in a separate database/cluster. |
| `NEST_CARE_MONGODB_DB` | Care database name, owner-supplied. |
| `NEST_CLOUDINARY_CLOUD_NAME` | Cloudinary account name. |
| `NEST_CLOUDINARY_API_KEY` | Cloudinary API key. |
| `NEST_CLOUDINARY_API_SECRET` | Cloudinary signing secret. |
| `NEST_PUSH_SENDER` | `fake` or `fcm`, defaults to `fake`. |
| `NEST_FCM_PROJECT_ID` | Firebase project ID. |
| `NEST_FCM_SERVICE_ACCOUNT_JSON` | Service-account JSON secret; never log. |
| `NEST_FCM_SERVICE_ACCOUNT_JSON_B64` | Optional base64 form of the service-account JSON. |
| `NEST_PUSH_TTL_CRITICAL_SECONDS` | Critical push TTL. |
| `NEST_PUSH_TTL_NORMAL_SECONDS` | Normal push TTL. |
| `NEST_PUSH_CHANNEL_CRITICAL` | Android critical notification channel. |
| `NEST_PUSH_CHANNEL_NORMAL` | Android normal notification channel. |
| `CAP_APP_ID_NURSE` | Nurse Android application ID. |
| `CAP_APP_ID_ADMIN` | Admin Android application ID. |
| `FIREBASE_PROJECT_ID`, `FIREBASE_PROJECT_NUMBER`, `FIREBASE_API_KEY`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_APP_ID_NURSE`, `FIREBASE_APP_ID_ADMIN` | Build-time Firebase registration values; GitHub secrets/variables only. |
| `NEST_BACKUP_ENABLED`, `NEST_BACKUP_HOUR`, `NEST_BACKUP_MINUTE`, `NEST_BACKUP_MAX_AGE_HOURS` | In-process nightly backup: on/off (default on), start time in `NEST_TZ` (default 01:30), and how recent a backup must be to count as done (default 20 h). GitHub's fallback uses the same limit via `BACKUP_MAX_AGE_HOURS`. |
| `NEST_B2_ENDPOINT`, `NEST_B2_KEY`, `NEST_B2_SECRET`, `NEST_BACKUP_BUCKET`, `NEST_BACKUP_PASSPHRASE` | Required by the backend internal backup runner. Use these prefixed names on the Nest backend service. `NEST_BACKUP_PASSPHRASE` must be kept as a separate offline recovery secret. |
| `B2_ENDPOINT`, `B2_KEY`, `B2_SECRET`, `BACKUP_BUCKET`, `BACKUP_PASSPHRASE`, `BACKUP_SOURCE_URI_PRIMARY` | Required GitHub Actions **repository secrets** for the fallback workflow. These are unprefixed because `.github/workflows/backup.yml` passes the secret names directly into the backup script. The primary URI must be reachable from GitHub runners. |
| `BACKUP_SOURCE_URI_CARE` | Optional GitHub repository secret for the separate care database. Without it, the GitHub fallback skips care-database dumps. |
| `BACKUP_RESTORE_URI` | Owner-controlled isolated restore target URI. Never point a restore drill at production. |

## Two-database rule

The owner must identify both MongoDB databases in the backup inventory. The internal runner uses the backend's primary and care database connections. The GitHub fallback uses explicit source URI secrets and therefore requires the selected database endpoint to accept connections from GitHub-hosted runners under narrowly scoped network rules. Do not broaden production database exposure just to make the fallback work; when that access is not acceptable, leave the GitHub dump fallback disabled and rely on the internal runner, provider-managed backups and owner-run restore drills. The care database GitHub fallback is optional and requires its own `BACKUP_SOURCE_URI_CARE` secret.


## New care settings (database settings, not secrets)

These values are organisation-managed care settings rather than environment secrets. They are listed here to keep deployment and readiness reviews explicit:

- `visits.adhoc_enabled` and `visits.adhoc_default_minutes`: control unscheduled visits. The nurse-specific override takes precedence over the organisation setting.
- `retention.coordinates_months`, `retention.photos_months`, and `retention.sos_months`: retention periods must be explicitly reviewed and set by the owner. A value of zero disables that automated purge/redaction path; it must not be interpreted as a recommended retention period.
- `retention.requests_months`: the existing public-enquiry retention job remains a separate path; align it with the organisation's approved policy before relying on the care retention settings for it.

No retention period is a legal recommendation. Obtain the organisation's approved policy before enabling automated deletion.

## Mail module configuration

The mail system uses a separate Neon Postgres database and the existing S3-compatible storage adapter with a dedicated private mail bucket. The mail feature flag defaults to `false`; configuring `NEST_PG_URL` alone does not expose mail to end users. All editable mail values are stored in `mail_settings` and resolve in this order: saved database value, matching `NEST_MAIL_*` environment variable, then the built-in default. `NEST_PG_URL` and `NEST_MAIL_SECRET_KEY` are environment-only. Secrets saved through the settings API are encrypted and are returned only as `set` / `not set`.

Do not add `NEST_PG_URL`, `NEST_MAIL_SECRET_KEY`, provider API keys, or real bucket credentials to GitHub Actions. Database access and backup/restore scripts are owner-run.
