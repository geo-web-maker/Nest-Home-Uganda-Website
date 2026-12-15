# MongoDB backup and recovery using Backblaze B2

## Approved topology

- Both application MongoDB databases remain external to Northflank and private.
- The backend is the primary backup runner and connects using its normal MongoDB connection. The GitHub Actions workflow is a configured fallback that can dump the primary database only when `BACKUP_SOURCE_URI_PRIMARY` is available to the runner and network policy permits it. Do not open a private database broadly just to enable this fallback; use narrowly scoped credentials and the provider's supported network-access controls.
- The care database fallback is optional and requires `BACKUP_SOURCE_URI_CARE`. Without it, GitHub Actions cannot produce a care-database backup; the internal backend runner may still back it up.
- Provider-managed backups and periodic owner-run restore drills remain independent recovery layers.
- Upload independent encrypted artifacts to Backblaze B2 using the B2 S3-compatible API.
- Configure B2 bucket Object Lock and retention in the B2 console. This configuration cannot be created from repository code and must be confirmed by the owner.
- Cloudinary photos are not included in MongoDB dumps. Enable Cloudinary's own backup option as required by the build plan.

## Owner-run backup procedure

1. On a trusted machine, install MongoDB Database Tools, OpenSSL, and AWS CLI.
2. Set `MONGODB_URI` for one database only, plus `BACKUP_LABEL=primary` or `BACKUP_LABEL=care`.
3. Set `BACKUP_PASSPHRASE`, `B2_ENDPOINT`, `B2_KEY`, `B2_SECRET`, and `BACKUP_BUCKET` through the shell's secret manager, not in shell history or source files.
4. Run `bash scripts/backup-mongodb-to-b2.sh`. Repeat for the other database with its own URI and label.
5. Confirm the uploaded objects and checksum files in B2. Confirm bucket Object Lock and retention are enabled.
6. Keep a recovery copy of `BACKUP_PASSPHRASE` offline. Losing it makes encrypted dumps unrecoverable.

## Restore drill

1. Choose a backup object and retrieve it to a trusted owner machine.
2. Create or select an isolated, disposable MongoDB restore target. It must not contain production data that needs to be preserved.
3. Set `BACKUP_RESTORE_URI` to the isolated target, `RESTORE_TARGET_ISOLATED=yes`, and `BACKUP_OBJECT_KEY` to the complete object key without the bucket prefix.
4. Run `bash scripts/restore-mongodb-from-b2.sh`.
5. Compare collection counts and representative non-sensitive records against the backup manifest or provider backup record. Record the date, object key, database label, counts, duration, and any issue in the owner's operational log. Never include secrets or personal/health data in the log.

## Automatic backups (backend first, GitHub as fallback)

The backend is always on, so it takes the backups itself:

1. Every night at `NEST_BACKUP_HOUR`:`NEST_BACKUP_MINUTE` (default 01:30 Africa/Kampala) the scheduler job `db_backup` (`backend/app/jobs.py`) dumps the primary and care databases, encrypts them with `NEST_BACKUP_PASSPHRASE` and uploads them to B2 under `mongodb/<label>/`. It needs `NEST_B2_ENDPOINT`, `NEST_B2_KEY`, `NEST_B2_SECRET`, `NEST_BACKUP_BUCKET` and `NEST_BACKUP_PASSPHRASE`; without them it skips and says why in the logs. It works on a free or paid database tier.
2. After a verified upload it writes `mongodb/<label>/latest.json` (time, object name, size, checksum, `source: backend`). If a marker is newer than `NEST_BACKUP_MAX_AGE_HOURS` (default 20) the job does nothing, so a restart or a second instance never doubles up.
3. `.github/workflows/backup.yml` runs at 03:30 Africa/Kampala as a safety net. Its first job only reads the markers from B2 (a few seconds). If both are recent it stops there and the dump job never starts. If one is missing or old (the backend was down or failed), the workflow dumps that database itself and writes the same marker with `source: github`. `Run workflow` with "force" ticked ignores the markers.
4. `GET /admin/care/ops/status` includes the last marker summary. The Admin page uses `GET /admin/care/ops/backup/health` for live database, scheduler, B2, secret-name and workflow-run diagnostics. It can dispatch `backup.yml` or run the internal B2 upload test. These actions require `system:manage`; they never return secret values.

GitHub repository secrets required by `backup.yml`: `B2_ENDPOINT`, `B2_KEY`, `B2_SECRET`, `BACKUP_BUCKET`, `BACKUP_PASSPHRASE`, and `BACKUP_SOURCE_URI_PRIMARY`. `BACKUP_SOURCE_URI_CARE` is optional and enables the separate care-database fallback. Optional repository variables: `BACKUP_SOURCE_DB_PRIMARY`, `BACKUP_SOURCE_DB_CARE`, `BACKUP_MAX_AGE_HOURS`. The first workflow job now fails fast and names any missing required secret; it never prints secret values. The primary URI must be reachable from GitHub-hosted runners under the database provider's network rules. If that is not acceptable for the deployment, do not enable the GitHub dump fallback: rely on the internal backend runner and provider-managed backups instead. A dispatch with `force=false` checks B2 markers and skips fresh backups; `force=true` intentionally runs a new dump.

Backups are tar.gz files of `<db>/<collection>.bson` plus index metadata, encrypted in `openssl enc -aes-256-cbc -pbkdf2` format. `scripts/restore-mongodb-from-b2.sh` restores both these and the older owner-run `mongodump` archives.

## Owner-run backups

The owner-run script (`scripts/backup-mongodb-to-b2.sh`) still works for an extra manual copy. A successful internal or GitHub backup means the encrypted upload and marker were verified; it is not a restore drill. The current `.github/workflows/restore-drill.yml` is a documentation reminder only and does not connect to MongoDB or restore/compare data.

## Retention and safety

- Keep backups encrypted before upload.
- Limit B2 application keys to the required bucket and operations.
- Use separate credentials for each MongoDB database where possible.
- Test restores periodically. A successful upload alone is not proof of recoverability.
- Do not run `--drop` except against the explicitly isolated restore target.
- Do not place real URIs, passphrases, B2 credentials, database names containing customer identifiers, or backup content in GitHub logs.
