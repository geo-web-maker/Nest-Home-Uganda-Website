# Instructions for AI code generators

Read this file first, then `docs/REPO_MAP.md`. Both are short on purpose.

## 1. Orient before you edit

1. Open `docs/REPO_MAP.md`. Use its "I want to..." table to find where a change belongs.
2. Open `docs/STATE.md` for what is done and what is next. Open `docs/BUILDER_INSTRUCTIONS.md` when you touch rules, versions, scopes or SMS.
3. Find the file's test next to it (`Foo.tsx` has `Foo.test.tsx`). Read it before you change behaviour.
4. For UI work, `reference/nest-all-features-mockups.html` is the canonical design and `docs/UI_RULES.md` is the rule for buttons and navigation.

## 2. Rules that fail a change

- **Do not edit generated copies.** `admin/src/_shared` is copied from `frontend/src` (`node scripts/sync-admin-shared.mjs`). `admin/src/shared/mail-rich` and `nurse/src/shared/mail-rich` are copied from `shared/mail-rich` (`node scripts/sync-mail-rich.mjs`). Edit the source, run the command, commit both.
- **Exact pinned versions only.** No `^`, no `npm update`, no unpinned installs. Use `npm ci`.
- **Scopes, not roles.** Users have a list of scopes and an `is_superadmin` flag. Never add roles.
- **No Motor.** The backend uses Beanie 2 on PyMongo async.
- **No secrets in git.** Only `.env.example`, with empty or dummy values. After you change care settings (`backend/app/modules/settings/care_keys.py`) run `python scripts/gen_env_docs.py`.
- **No new libraries, pages, fields or settings** that the spec does not ask for.
- **Small diffs.** Edit existing files in place. Rewrite a file in full only if you created it in this task.
- **Text style** in code, comments and UI strings: plain English, short sentences, no emoji, no em dash (use a hyphen or a comma).
- **Never write source inputs.** Leave `reference/` and `design/` as they are.
- **One commit per job.**

Public website work goes in `frontend-thread/` (the live site). `frontend/` is phased out but still feeds `admin/src/_shared`. Read `docs/FRONTEND_THREAD.md` before touching either.

## 3. UI rules in short

One primary action per view. No more than three buttons together: put the rest under `MoreActions` (`admin/src/components/admin/MoreActions.tsx`), with destructive actions last and in the danger style. Use the shared `Button` and `ButtonGroup`. Touch targets are at least 44 px. Full rules: `docs/UI_RULES.md`. Check with `node scripts/audit-button-clusters.mjs`.

## 4. Before you say it works

Run what applies and report the real result. If you could not run something, write "NOT RUN" and say why.

| You changed | Run |
| --- | --- |
| `admin/` | in `admin/`: `npm run lint && npm run typecheck && npm run test` |
| `nurse/` | in `nurse/`: the same three |
| `frontend/` or `frontend-thread/` | in that folder: the same three, then `node scripts/sync-admin-shared.mjs --check` |
| `shared/mail-rich` | `node scripts/sync-mail-rich.mjs --check` |
| `backend/` | in `backend/`: `ruff check . && ruff format --check . && pytest -q` |
| any button or row actions | `node scripts/audit-button-clusters.mjs --check docs/button-clusters.baseline.json` |
| any `scripts/` file | `node --test scripts/__tests__/*.test.mjs` |
| any folder, or an app's npm scripts | `node scripts/generate-repo-map.mjs` |

## 5. Keep the map current (required)

`docs/REPO_MAP.md` is generated. Do not edit it by hand.

1. When you **add, rename or remove a folder**, or change an app's `package.json` scripts, run `node scripts/generate-repo-map.mjs` and commit the result.
2. If it reports "No description for folder X", add one line for X to `docs/repo-map.json` (in `dirs`, or in `child_roots` for feature and module folders). Describe what the folder is for, in one sentence, in plain English. Do not guess: open the folder first.
3. When you add a new kind of task people will ask about, add a row to `tasks` in `docs/repo-map.json`.
4. When you add or remove a generated copy, update `mirrors` in the same file.
5. At the end of every session, update `docs/STATE.md` as well.

CI runs `node scripts/generate-repo-map.mjs --check` and fails when the map is stale.
