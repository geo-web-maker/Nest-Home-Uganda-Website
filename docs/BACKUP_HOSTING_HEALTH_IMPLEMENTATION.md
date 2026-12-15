# Backup and hosting health page

The `/backups` admin page now reports live backend diagnostics for MongoDB, the internal scheduler, B2 access, backup markers, and the GitHub Actions fallback. It also offers two deliberately confirmed test actions:

- **Internal backup test**: runs the backend's encrypted primary/care backup path and verifies the uploaded object and marker. This writes a new backup object and consumes database, network, and B2 resources. It does not restore or modify the live database.
- **GitHub backup test**: dispatches `.github/workflows/backup.yml`. With `force=false`, the workflow checks the shared B2 markers and skips recent backups; with `force=true`, it attempts a fresh fallback dump.

The diagnostics reveal only GitHub secret/variable names, never secret values. A name being present cannot prove that its value is valid; the workflow validates required values when it runs. `BACKUP_SOURCE_URI_CARE` is optional and controls whether the GitHub fallback can back up the separate care database.

## Interpretation and limits

- A B2 `head_bucket` check is read-only and does not prove write access. The internal backup action is the real upload/write test.
- A fresh `latest.json` marker proves that an encrypted object and checksum were uploaded and size-verified. It does **not** prove the archive can be decrypted or restored.
- The current GitHub restore-drill workflow is only a reminder/manual checklist; it does not connect to MongoDB or perform a restore.
- Render/Vercel/Northflank billing, CPU/memory, host uptime, and provider incidents are not queried by this page.
- The backend and its namespaced copy in Multi-Site-Hosting must stay in sync. Check this with the command below.

## Required configuration

Backend service variables: `NEST_MONGODB_URI`, `NEST_B2_ENDPOINT`, `NEST_B2_KEY`, `NEST_B2_SECRET`, `NEST_BACKUP_BUCKET`, `NEST_BACKUP_PASSPHRASE`, `NEST_BACKUP_ENABLED`, `NEST_BACKUP_HOUR`, `NEST_BACKUP_MINUTE`, `NEST_BACKUP_MAX_AGE_HOURS`, `NEST_TZ`, `NEST_GITHUB_REPO`, and `NEST_GITHUB_TOKEN`.

GitHub repository secrets: `B2_ENDPOINT`, `B2_KEY`, `B2_SECRET`, `BACKUP_BUCKET`, `BACKUP_PASSPHRASE`, and `BACKUP_SOURCE_URI_PRIMARY`. Optional secret: `BACKUP_SOURCE_URI_CARE`. Optional repository variables: `BACKUP_SOURCE_DB_PRIMARY`, `BACKUP_SOURCE_DB_CARE`, and `BACKUP_MAX_AGE_HOURS`.

The GitHub token needs Actions read/write, Secrets read, and Variables read permissions on the configured repository to support all diagnostics and dispatch. Do not add broad database network access just to make GitHub backup work; the primary URI must be reachable from GitHub-hosted runners under the database provider's network policy.

## Regression checks

From `Nest-Home-Uganda-Website/backend`:

```bash
ruff check .
ruff format --check .
pytest -q tests/test_backup_ops.py tests/test_db_backup.py tests/test_github_backup_env.py tests/test_github_builds.py
```

From `Nest-Home-Uganda-Website/admin`:

```bash
npm ci
npm run typecheck
npm run test -- src/features/admin/BackupsAndRetention.test.tsx
npm run build
```

From the Multi-Site-Hosting repository root:

```bash
python scripts/check_nest_sync.py ../Nest-Home-Uganda-Website/backend/app projects/nest
```

Live provider verification still requires the deployed backend's actual B2 credentials, GitHub token, network access, and a controlled restore target. Never use the production database as a restore target.
