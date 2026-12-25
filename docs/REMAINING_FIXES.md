# Remaining fixes status — 23 December 2026

This pass resumed from item 3. Items 1 and 2 were already marked complete in the supplied handoff and were not changed.

| Item | Status after this pass |
|---|---|
| 1. Permissions | Already complete before this pass; not reopened. |
| 2. Test setup | Already complete before this pass; not reopened. |
| 3. Backend failures | **Partial.** Fixed unknown invitation scopes, short reset/link-check token acceptance, and the Admin fallback password-link path. Focused schemas, version/release rules, enquiry/feedback rules, scope rules and invite-link helper tests pass (86 total). Full API/DB integration, HTTP contract, isolated failures elsewhere and the two historical collection errors remain unverified because the current runtime lacks Beanie and cannot install the pinned backend dependencies. |
| 4. Admin practice tours | Source/anchor regression coverage exists and Guide script regressions pass. The 15 rendered tour cases were not run; still unverified. |
| 5. Other Admin tests | “Add note” expectations and duplicate privacy-version label were corrected. Backup diagnostics are source-guarded by `system:manage`. Client location-editor failures remain unverified. |
| 6. Live site | Contact map placeholder, privacy draft fallback, application-form validation order and job-detail request mocks were corrected. Vitest/Playwright were not run; article-formatting test remains unverified. |
| 7. Nurse DB close | Test cleanup now clears Dexie tables transactionally without deleting the open database. Vitest not run. |
| 8. Script checks | Worker source copies synchronized; Guide demo assertions corrected; repo map regenerated. Repository Node suite passes **81/81**. |
| 9. Nurse bundle | **Open.** No built `nurse/dist` was available to measure; dependencies could not be installed. Budget was not raised. |
| 10. External links | Licence-notice URLs are excluded from both root and `frontend-thread` checks; executable content remains checked. Root script regression is included in the passing suite. |
| 11. Ruff | **Open.** `ruff-format.patch` is absent from the archive and Ruff is unavailable. No Ruff format/lint pass is claimed. |

## Validation performed

- `node --test scripts/__tests__/*.test.mjs` — **81 passed, 0 failed**.
- `node scripts/generate-repo-map.mjs --check` — PASS.
- Focused isolated backend tests — **86 passed** across schemas, password policy, app release/version, enquiry, feedback, scopes and nurse invite link helpers. This is not a full backend pytest run; see `TEST_VALIDATION_REPORT_2026-12-23.md`.
- `python -m compileall -q backend/app backend/tests` — PASS (syntax only).
- TypeScript/TSX syntax-only scan — 1,044 files, 0 syntax diagnostics (not a semantic typecheck).
- `node --check frontend-thread/scripts/check-no-external.mjs` — PASS.

## Validation still required

Backend pytest and MongoDB tests; Admin, Nurse and frontend-thread Vitest; semantic typechecks; lint and production builds; Playwright/browser tests; mobile/WebView acceptance; Nurse bundle measurement; and Ruff formatting/lint. These were blocked by absent app/backend dependencies, unavailable package-index access and the absence of MongoDB. The runtime is Node v22.16.0 while `frontend-thread` declares Node >=22.22.2. No Git commits were possible because this extracted archive has no `.git` directory.

**Overall: partial completion; not release-ready.** See `docs/STATE.md` for the detailed repair notes and limitations.


## Latest validation pass - 23 December 2026

- **Backend fixes:** unknown `UserInvite.scopes` values are rejected against the central scope registry; `SetPasswordIn` and `LinkCheckIn` require an opaque token of at least 24 characters, preserving the established 24-character password-policy contract; staff password links include `/admin` when Admin and the public site share the same origin.
- **Focused backend tests:** 85 passed across users schemas (7), password policy (5), app version rules (8), app release pure/schema checks (9), enquiry rules (18), feedback rules (16), scope rules (19) and nurse invite link helpers (4). Tests were isolated from the repository conftest; temporary Beanie/PyMongo shims only supplied import/model shapes, not DB behavior.
- **Repository Node suite:** 81 passed, 0 failed. Repo-map, shared-copy sync, mail-rich sync, button audit and Python compileall checks pass.
- **Full backend pytest:** blocked at `tests/conftest.py` by missing `beanie`. Installing the pinned lockfile was attempted but package-index DNS failed. The historical two collection errors and MongoDB tests cannot be reproduced until dependencies are installed.
- **Admin/Nurse/frontend-thread Vitest:** attempted, but `vitest` is not installed. Offline `npm ci` fails with `ENOTCACHED`; Node v22.16.0 is below `frontend-thread`'s declared >=22.22.2.
- **Ruff:** not installed; package-index access unavailable. The referenced `ruff-format.patch` is not in the archive.

See `TEST_VALIDATION_REPORT_2026-12-23.md` for the exact commands and validation boundary. Full backend, app, MongoDB, browser and device validation remains outstanding; not release-ready.
