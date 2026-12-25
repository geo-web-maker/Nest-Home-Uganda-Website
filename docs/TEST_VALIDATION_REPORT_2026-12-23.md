# Test validation report - 23 December 2026

## Changes made in this validation pass

- `backend/app/modules/users/schemas.py`: `UserInvite.scopes` now rejects IDs that are not in the central scope registry. This closes a gap where a list of arbitrary scope strings passed request validation and was left for later business logic to reject.
- `backend/app/modules/users/service.py`: staff password links now include `/admin` when Admin falls back to the same origin as the public site, while standalone Admin origins remain unchanged. This fixes the nurse-invite link test regression found during validation. Added a regression test for the standalone Admin origin too.
- `SetPasswordIn.token` and `LinkCheckIn.token` now require at least 24 characters. The existing password-policy contract explicitly accepts a 24-character token, so the schema minimum preserves that compatibility while rejecting shorter values. Tokens issued by the backend are longer (`secrets.token_urlsafe(32)`).
- `backend/tests/test_users_schemas.py`: added direct coverage for the link-check token length requirement. Existing schema tests cover unknown invitation scopes and password-setting token validation.

## Tests that passed

| Check | Result |
|---|---:|
| Repository Node test suite | 81 passed, 0 failed |
| User schema tests | 7 passed |
| Password policy tests | 5 passed |
| App version rule tests | 8 passed |
| App release pure-rule/schema tests | 9 passed, 10 integration tests deselected |
| Enquiry rule tests | 18 passed |
| Feedback rule tests | 16 passed |
| Scope rule tests | 19 passed |
| Nurse invite link helper tests | 4 passed |
| Focused Python tests total | 86 passed |
| `python -m compileall -q backend/app backend/tests` | Passed |
| Repository map check | Passed |
| Admin shared-copy sync check | Passed, 128 files across 10 source groups |
| Mail-rich shared-copy sync check | Passed |
| Button-cluster audit | Passed, 408 files scanned |

The isolated Python tests were copied outside the repository test tree so the repository's `tests/conftest.py` would not import the unavailable database stack. The enquiry, feedback and scope groups needed a temporary test-only Beanie shape stub to construct Pydantic document models. The nurse invite link helper test also needed import-only Beanie/PyMongo shims. These shims were outside the project and do not emulate MongoDB, Beanie queries, or persistence. The 86-test count therefore represents focused schema/rule/link-helper coverage only, not a full backend test run.

## Checks blocked by this runtime

### Full backend pytest

`env -u TEST_MONGODB_URI PYTHONPATH=. python -m pytest -q` stops while importing `backend/tests/conftest.py` because the active Python environment does not have Beanie installed:

`ModuleNotFoundError: No module named 'beanie'`

Installing `backend/requirements.lock` into the dedicated virtual environment was attempted, but package-index DNS resolution failed. The full backend suite, the historical two collection errors, and MongoDB-backed tests therefore remain unverified. The current runtime fails before test collection and cannot establish whether those historical two files still fail.

### Admin, Nurse and public-site Vitest

The Vitest commands were attempted in `admin/`, `nurse/` and `frontend-thread/`; each stops with `vitest: not found`. `npm ci --offline` was attempted in all three apps and failed because required package tarballs are not present in the npm cache (`ENOTCACHED`). No online install was possible in this runtime.

The runtime is Node v22.16.0. `frontend-thread` declares Node >=22.22.2, and some locked transitive dependencies require Node >=22.19.0 or >=22.22.2. App lint, semantic typechecks, production builds, browser tests and the Nurse bundle-size measurement remain NOT RUN.

### Ruff

Ruff is not installed, and installing packages is blocked by package-index DNS failure. `ruff check` and `ruff format --check` remain NOT RUN. The previously referenced `ruff-format.patch` is not present in the supplied project archive.

## Current conclusion

The focused backend schema/rule checks and repository-level Node checks pass. The full backend suite and frontend app suites have not passed or failed; they are blocked before execution by missing dependencies. MongoDB, Playwright/browser and device/WebView validation are still outstanding. This project is not certified release-ready by this validation pass.
