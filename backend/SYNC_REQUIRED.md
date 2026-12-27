# SYNC REQUIRED: Nest backend and Multi-Site-Hosting copy

The Nest backend exists in TWO places and the two copies MUST be kept in sync at all times:

- Nest-Home-Uganda-Website:  `backend/app/...`  (imports use `app.`)
- Multi-Site-Hosting:        `projects/nest/...`  (imports use `projects.nest.`)

Rules
1. Every backend change (agreements, storage, mail, config, jobs, models, schemas, migrations) goes into BOTH copies in the same change.
2. The only intended difference is the import prefix (`app.` versus `projects.nest.`).
3. Before every release run the parity check from the Multi-Site-Hosting root:
   `python scripts/check_nest_sync.py <path-to-Nest>/backend/app projects/nest`
   It lists files that differ (ignoring the import prefix) and exits with an error if any do.
4. Never ship one zip without the other.

## Last full sync
2026-11-08: both copies were brought level. The Multi-Site copy gained the audit, TOTP, mail-outcome and invite work from here; this repo gained `local_expiry_date`, the agreement failure reasons and their tests, plus `docs/AGREEMENT_LINKS.md`.

2026-11-09: agreement OTP resend cooldown, readable certificate, public signed-PDF download and the `/verify` authenticity check (adds `segno`) were applied to both copies; parity check passes.

2026-11-10: `TotpRequired` error, `modules/test_accounts` and the seed hook were applied to both copies; parity check passes.
2026-11-10 (later): test accounts reworked to nurse + admin; mail sandbox (`mailbox.is_test`, migration 0013), `User.is_test`, purge and relationship endpoints applied to both copies; parity check passes.
2026-11-10 (later still): scope-based test-account access/scenarios/link, core/sandbox.py (SMS, push, system mail guards), created_by on care clients and places, photo-file purge applied to both copies; parity check passes.
2026-11-14: standalone-admin backend changes (`admin_url`, root-path staff links, passkey RP/origins) and the sandbox/test-accounts + pin-first-places work are both in this copy and in Multi-Site-Hosting `projects/nest`; parity check passes.

2026-11-15: agreement "ask Bloomwell to fill in" assistance flow (fill mode, assistance-requested email, staff-entered fields, "details ready" notify), billing A4 invoice/receipt render changes (stamp, per-page verify block/footer, centred QR) applied to both copies; billing modules brought to the same formatting; test_agreement_assistance.py added to both; parity check passes ("In sync.").

2026-11-15 (later): billing Delete (issued/void invoice, receipt) with released numbers, `billing_deletions` record and `POST /admin/billing/{invoices,payments}/{id}/delete`, `GET /admin/billing/deletions`; `storage_ref`/`number_generation` on invoices and receipts; new `BillingDeletion` model registered; test_billing_delete.py added to both copies; parity check passes ("In sync.").

2026-11-15 (evening): agreement field autosave limit raised to 240 per 15 minutes per session; a refused field no longer blocks the others (response carries `rejected`); test_agreement_partial_save.py added to both copies; parity check passes ("In sync.").

2026-11-18: care forms backend (P1-P3): `modules/care_forms` (models, rules, context, render, service, router, templates), UNMC fields on `NurseProfile`, `patient_type`/`agreement_id`/`patient_overrides` on `CareClient`, `care_forms.*` care settings, check-in/check-out gates in `field/service.py`, new models registered, `jinja2` added; care_forms tests added to both copies.

2026-11-19: test client and day controls: `modules/test_accounts/client.py` (new), new config fields in `models.py`, `/admin/test-accounts/client/*` in `router.py`, purge and reset hooks in `service.py`, `core/sandbox.py` `acting_as`, `care_ops/dispatch.py`, and `jobs.py` (`run_care_alerts` / `run_timesheet_generation` take `nurse_ids`) applied to both copies; test_test_client.py and test_test_sandbox.py added to both copies; parity check passes ("In sync."). Hosting copy: the database tests there need the `mongo` fixture from the Nest repo's conftest, so they run in the Nest repo.

2026-11-19 (mail 500 fix): bare `$n` parameters inside `jsonb_build_object` now cast (attachment download, original download, spam report, attachment-infected audit, reprocess, quota warning, purge, outbox render notes); test_mail_audit_sql_casts.py added to both copies; parity check passes ("In sync.").

2026-11-20 (Neon autosuspend, both copies): the Mongo wake markers existed only in the hosting copy, so this repo still polled Neon every 5/10 minutes, pinged and drained Neon from every `/health`, ran the quota check hourly and wrote a Neon row per audited 4xx error, which kept the compute awake. Ported to this repo from `projects/nest`: `core/wake_state.py`, `core/audit_throttle.py`, `modules/mail/wake_rules.py` (new); `jobs.py` (outbox/scan ticks read the Mongo marker first, quota check once a day at 00:05), `modules/mail/{outbox,scan_queue,db,inbound,router,settings_service}.py`, `main.py`, `registry.py` (registers `WakeState`, `AuditThrottle`); tests `test_wake_state.py`, `test_audit_throttle.py`, `test_nurse_invite_link.py`, `test_password_policy.py` and the updated outbox-poll test. Parity check passes ("In sync."). Rule of thumb: nothing that runs on a timer, from `/health` or from a badge poll may query Neon unless a Mongo marker says work is due.

2026-11-20 (pool): `modules/mail/db.py` asyncpg pool now `min_size=0` in both copies, so the mail pool holds no standing Postgres connection while idle (family tree already opens connections lazily). Parity check passes ("In sync.").
2026-11-20 (pool, later): `max_inactive_connection_lifetime=60` added next to `min_size=0` in both copies. asyncpg's default idle lifetime is 300 seconds, the same as Neon's 5-minute suspend window, so it is now set explicitly to 60 seconds. Parity check passes ("In sync.").
2026-11-20 (pool, final): `max_inactive_connection_lifetime` lowered from 60 to 30 seconds in both copies (with `min_size=0`), so the mail pool shows no idle Postgres connection for long. Parity check passes ("In sync.").

2026-11-20 (release key): `release_publish_key` in `core/config.py` and `POST /app-bundles/releases` (header `X-Release-Key`, disabled unless `NEST_RELEASE_PUBLISH_KEY` is 32+ characters) in `modules/app_releases/router.py`, applied to both copies; tests added to the Nest repo only (hosting copy has no tests dir); parity check passes ("In sync.").

2026-11-20 (admin builds): `modules/app_releases/github_builds.py` (new), `GET/POST /admin/app-releases/builds` in `router.py`, `github_repo`/`github_token`/`github_branch` in `core/config.py` applied to both copies; tests (`test_github_builds.py`, scope-test body) in the Nest repo only; parity check passes ("In sync.").

2026-11-20 (release checks): `modules/app_releases/preflight.py` (new) and `POST /admin/app-releases/preflight` (authenticator session required) in `router.py`, applied to both copies; Diagnostics "Releases" tab in the Admin app; tests (`test_release_preflight.py`) in the Nest repo only; parity check passes ("In sync.").

2026-11-21 (client guard): `core/client_guard.py` (new: Mongo policy `client_policy`, in-memory traffic ledger and throttle), `core/errors.py` (`UpgradeRequired` 426, `ClientBlocked` 403), `modules/mail/router.py` (`/mail/mailboxes` and `/mail/unread` now run the guard; `GET/PUT /mail/admin/client-policy`, `GET /mail/admin/client-traffic`), `main.py` (CORS allows `X-Client-Build`), `registry.py` (registers `ClientPolicy`); `tests/test_client_guard.py` added to both copies. Parity check passes ("In sync."). Run `bash scripts/gen-types.sh` in the Nest repo so `openapi.json` / `api.d.ts` list the three new routes (test_route_coverage checks this). When a client change ships, bump `CURRENT_BUILD` in `client_guard.py`, `CLIENT_BUILD` in `frontend/src/lib/api/clientBuild.ts` (then sync to admin `_shared`) and `nurse/src/lib/clientBuild.ts`, together.

2026-11-21 (app versions): version numbers are now `<apk>.<a>.<b>` and assigned by the server. `modules/app_releases/planner.py` (new) and `rules.py` (`next_apk_version`, `next_web_version`, `plan_versions`; the web counter runs 0.1 to 99.99 per APK and starts again when a new APK is published), `github_builds.py` (numbers come from published releases, not package.json; no package.json commit; a tag left by a failed build is replaced so the number is retried; automatic web runs are listed), `router.py` (`GET /app-bundles/{app}/next-version` with `X-Release-Key`; `/version?platform=web` lists web bundles; fixed a stray-lines syntax error at the end of the file), `preflight.py` (next-number check), `schemas.py` (`BuildItem.version` optional) applied to both copies; tests `test_app_versioning.py`, `test_github_builds.py`, `test_release_preflight.py`, `test_track_c_app_releases.py` updated in the Nest repo (hosting copy has the first three). Run `bash scripts/gen-types.sh` after a route change (done for this one). Parity check passes ("In sync.").

2026-11-23: push diagnostics (modules/push/diagnostics.py + router.py, scope push:diagnostics, TOTP-guarded /admin/push/diagnostics/*), fcm.py now sends every push at high priority and adds send_push_detailed, test_push_diagnostics.py added to both copies; parity check passes ("In sync.").

2026-12-05 (two-way sync): the copies had drifted both ways. Hosting copy gained the Nest originals of the app-switch work (`core/config.py` env aliases and Android package defaults, `modules/auth/{models,auto_sso}.py`, `modules/field/{router,service}.py` using `get_active_nurse_profile` and `admin_app_allowed`, `modules/nurses/*` incl. `ensure_nurse_profile` and provisional staff numbers, `modules/users/service.py`, `modules/settings/service.py`, `modules/push/diagnostics.py`, migration 0020 exclusion in `migrate.py`, router order in `registry.py`), replacing the hand-rebuilt versions from 2026-12-04. Nest copy gained the hosting-only work: visit location tracking (`VisitTrackPoint`, `POST /field/visits/{id}/track`, `TrackBatchIn`), mail push deep links (`mail_deep_link`, `message_id` through inbound/core_service) and `deep_link` in care alert/SOS pushes. Parity check passes ("In sync."). TODO in the Nest repo: run `bash scripts/gen-types.sh` (new route `/field/visits/{visit_id}/track`) and add a track test to both copies.

2026-12-05 (session resilience, both copies): refresh-token grace window (`refresh_grace_seconds` default 20, `refresh_grace_max_reuses` default 3 in `core/config.py`; `RefreshToken.rotated_at`/`grace_uses`; `rotate_if_active` and `claim_grace_reuse` in `auth/repository.py`; `auth/service.py: refresh()` no longer ends every session when a just-rotated token is replayed inside the window; logout, force sign-out and old tokens still do). `/auth/app-access` now filters releases in the query, caches release availability for 45 seconds and answers with `degraded: true` instead of failing when that lookup breaks (`auth/handoff_router.py`). Tests `test_refresh_grace.py`, `test_app_access_resilience.py`, `test_nest_registered_routes.py` added to both copies. No migration needed. Parity check passes ("In sync."). Nest repo now has `.github/workflows/nest-sync.yml`; the hosting repo has `make nest-sync`.


2026-12-07 (backend parity confirmation): `backend/app` and the mounted `projects/nest` application code were checked with `scripts/check_nest_sync.py`; result: `In sync.` The 21 numbered Python migrations also match after the expected import-prefix rewrite. Current mail SQL payloads match; the hosting copy retains legacy migration filenames and historical duplicates for compatibility. The documented `pywebpush` pin difference (Nest 2.3.0, hosting 2.5.0) remains intentional. No tests, builds or lint commands were run. See `BACKEND_SYNC_REPORT.md`.

2026-12-07 (feedback, both copies): `modules/feedback` (models, schemas, rules, repository, service, templates, router with `/public/feedback` and `/admin/feedback`), `feedback:read`/`feedback:write` scopes, `FeedbackForm`/`FeedbackInvite`/`FeedbackResponse` registered and both routers mounted in `registry.py`, migration 0022 (feedback indexes) and `test_feedback_rules.py`. The hosting copy had none of it, so the admin feedback pages got 404 from `/api/v1/admin/feedback`. Parity check passes ("In sync."). Redeploy the multi-host so migration 0022 runs; no tests were run.

2026-12-08 (feedback sample PDF, both copies): `modules/feedback/render.py` (blank printable form via WeasyPrint, all question types, escaped text), `service.sample_pdf`, `GET /admin/feedback/{form_id}/sample.pdf` (feedback:read, works on drafts, nothing audited) and `test_feedback_render.py`. Admin: Download sample PDF button in the feedback editor. Parity check passes ("In sync."). Run `bash scripts/gen-types.sh` in the Nest repo for the new route.

2026-12-08 (feedback sample PDF watermark, both copies): draft forms are stamped DRAFT and closed forms CLOSED on every page of the sample PDF; open forms have no stamp. `modules/feedback/render.py` and `test_feedback_render.py` updated. Parity check passes ("In sync.").

2026-12-13 (feedback links, both copies): `modules/feedback` now returns full links built from `frontend_url`: `InviteOut.link` and `FormDetail.public_url` (`service.public_link`, empty string when the URL is not configured). The admin no longer builds links from `VITE_PUBLIC_SITE_URL` and disables Copy when the link is empty. `test_feedback_links.py` added to both copies. Parity check passes ("In sync."). Requires `NEST_FRONTEND_URL` on every deployment.

## 2026-12-14: content admin update (mission/vision, site text, import/export, dead settings)
Changed in BOTH copies: modules/content_transfer.py, content_transfer_sample.py (new), settings/{defaults,service,schemas,router}.py,
settings/site_text_keys.json (new, package data), enquiries/service.py (admin WhatsApp prefix and number), tests/test_content_transfer.py (new).
Nest repo only: pyproject.toml (mongomock-motor dev dep, package data), regenerated frontend/src/types/openapi.json and api.d.ts.

## 2026-12-14 (later): rich text, sections, styling export
Both copies: core/rich_text.py (new), pages and articles models/schemas (body sanitiser), content_transfer.py (sections list, selective export, styles/), content_transfer_sample.py, tests/test_content_transfer.py.
Nest repo only: regenerated frontend types; new frontend RichText + admin RichTextEditor, ContentSections, dompurify dependency.

2026-12-14 (admin media public images): synced the latest Nest media implementation to Multi-Site-Hosting `projects/nest`: `modules/media/service.py` now persists the application public URL and serves validated media objects through `public_image`; `modules/media/router.py` exposes `/public/media/{media_id}` with cache and content-sniffing headers; `registry.py` mounts the public media router. The import-prefix-normalized parity check reports `In sync.` Hosting-only dependency pins and environment configuration were preserved. No tests, builds or lint commands were run.

2026-12-15: parity restored. The Multi-Site copy was missing the public media URL work from 2026-12-14 (`modules/media/router.py` `public_router` and `GET /public/media/{id}`, `modules/media/service.py` `public_image` and the stable `public_url`, and the `media_router.public_router` line in `registry.py`). Copied from this repo with the import prefix changed; parity check passes ("In sync."). No other backend change in this pass (the admin screens, Worker and app-side connection check are frontend only).

2026-12-15: in-process nightly database backup (core/db_backup.py, jobs.py run_db_backup, config backup_* settings, care_ops /ops/status last_backup) and test_db_backup.py applied to both copies; GitHub fallback .github/workflows/backup.yml (Nest repo only) skips when B2 marker latest.json is fresh; parity check passes ("In sync.").

2026-12-19: media optimisation (WebP copies at 320/640/1024/1600, `?w=` on `GET /public/media/<id>`, backfill of old uploads, `optimize.py`, `pillow==12.2.0`) applied to both copies; test_media_optimize.py added to both; media files are identical apart from the import prefix. The wider parity check still lists other files that differ between the two zips supplied on this date; those differences were there before this change.

2026-12-20 (two-way sync, both copies): the hosting copy had the applicant career sender (`career@` shared mailbox: `modules/applications/{messages,schemas,service}.py`, `modules/mail/providers.py` `_sender_local_part`, `modules/notifications/providers.py` `from_address`/`from_name`) that this repo lacked; copied here with the import prefix changed, plus its tests (`test_applicant_career_sender.py`, `test_app_switch_routes.py`, `test_push_deep_links.py`, `test_visit_track.py`). This repo had the admin copy-link work (`modules/users/{schemas,service}.py`: `link` channel, one-time set-password link returned and not sent; `test_users_copy_link.py`) that the hosting copy lacked; copied there. Parity check passes ("In sync."). No tests, builds or lint commands were run.

2026-12-20 (device-bound refresh tokens, both copies): `RefreshToken` gains `family_id`, `device_hash`, `replaced_by` (optional, no migration). Sign-in and refresh read the `X-Device-ID` header (already in CORS). A token with a device hash is refused from any other device and that sign-in ends. A replay of an old token now ends only its own sign-in (`revoke_family`), not every session of the user; tokens from before this change still end every session. A same-device replay of a token whose reply was lost is recovered while its replacement is unused (`_recover_lost_reply`). Existing tokens are bound the first time a device id is sent. Tests added to `test_refresh_grace.py`. Redeploy the backend, then the apps.

2026-12-26: practice-tour sign-off (`modules/guide_checks`, registered in `registry.py`; test_guide_checks.py; updated scope and route coverage tests) added to the Nest repo ONLY. The Multi-Site-Hosting `projects/nest` copy still needs it.

2026-12-27: phase one sign-in protection (Turnstile on browser sign-in, 10 app tries per 15 minutes) and trusted devices (`modules/auth/devices.py`, `TrustedDevice`/`DeviceCode`, `GET/DELETE /auth/devices`, `NEST_LOGIN_DEVICE_APPROVAL` off by default, migration 0023) applied to both copies. See `docs/SIGN_IN_PROTECTION.md` in the Nest repo. Tests were not run on the hosting copy.
