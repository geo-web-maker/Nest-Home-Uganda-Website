# Backend Sync Report — 7 December 2026

## Result

The Nest backend source and the mounted Nest backend copy are synchronized for application code.

- Source: `errornest/backend/app/`
- Mounted copy: `errormulti/projects/nest/`
- Parity check: `python scripts/check_nest_sync.py <Nest>/backend/app projects/nest` reported `In sync.`
- Checked application areas: `core/`, `modules/`, `jobs.py`, `main.py`, `registry.py`, `migrate.py`, and `seed.py`.

## Migrations and deployment-specific files

- The 21 numbered Python migrations are present in both copies. The only source/mounted differences are the expected `app.` versus `projects.nest.` import prefixes.
- The current mail SQL migration payloads are present in both copies. In the mounted copy, the historical filenames `0007_inbound_log.sql`, `0008_web_push.sql`, and `0009_message_header_index.sql` are retained alongside the current Nest filenames. Their SQL contents match the corresponding current migrations. The older nested `mail_migrations/` directory is also retained for compatibility; the mounted app resolves the top-level migration directory.
- Hosting-specific changes were preserved: mounted cookie path, `NEST_CARE_` environment prefix, namespaced imports, and the adjusted migration-directory path.

## Known intentional dependency difference

- The standalone Nest backend pins `pywebpush==2.3.0`; the hosting repository pins `pywebpush==2.5.0`. This difference is already documented in `projects/nest/SYNC_REQUIRED.md` and was left intact rather than changing a deployed dependency as part of a code sync.

## Verification boundary

No tests, builds, or lint commands were run, as requested. The parity script and file-content comparisons are synchronization checks, not test-suite execution.
