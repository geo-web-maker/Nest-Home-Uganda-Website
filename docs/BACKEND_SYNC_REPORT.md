# Backend Sync Report - 20 December 2026

## Result
`backend/app/` and `projects/nest/` are in sync (`python scripts/check_nest_sync.py <Nest>/backend/app projects/nest` reports `In sync.`).

## Two-way changes
- Hosting to Nest: applicant `career@` sender (applications messages/schemas/service, mail providers, notification providers) and four tests.
- Nest to hosting: copy-link `link` channel in `modules/users/{schemas,service}.py` and `test_users_copy_link.py`.

- Both: automatic restore check counts as the restore test. `core/restore_drill.py` adds `drills_all_passed`, `modules/care_admin/router.py` marks `ops.restore_test_passed` as set when both databases passed within 3 days, and `tests/test_restore_check_readiness.py` covers it.
- Both: device-bound refresh tokens and per-sign-in revocation (`modules/auth/{models,repository,service,router,handoff_router}.py`, `tests/test_refresh_grace.py`). Details in SYNC_REQUIRED.md.

## Verification boundary
Only the parity checker was run. No tests, lint or builds. Deploy the multi-host to serve the new link channel.
