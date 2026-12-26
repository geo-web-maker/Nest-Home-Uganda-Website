# Nest Guide: Phases 1–6 implementation and acceptance record

**Status: source implementation delivered; runtime/device acceptance incomplete; production release NOT READY.**

This document follows the uploaded `NEST_TOUR_REWORK_CHATGPT.md` phase order. Phases were implemented consecutively on top of the Phase 0 repository. Failed or unavailable checks are recorded; they do not erase the source work already completed.

## Phase hand-back

### Phase 1: fake server and fixtures for toured screens

Expanded the nurse fake server and seed records to provide fictional Today/visit data, an active visit, a separate active record for forms and photos, care forms, documents, history, timesheets, mail, profile, application version metadata and sync/SOS support. IDs use `DEMO-`; demo email values use `.invalid`; data dates are relative to the current date.

Expanded the admin fake server for the actual Admin app and its navigable screens: care clients, places, nurses, visits, flags, alerts, SOS, timesheets, notifications, settings, data requests, care forms, audit, SMS status, agreements/templates/diagnostics, invoices and receipts, users/scopes, reports, releases/builds, backup/restore drills, mailboxes/messages/diagnostics, website content, feedback, applications, media and test accounts. Writes mutate or return practice-only results; no actual email, SMS, push, app download, payment, backup, deletion, data export or external delivery is performed by the fixtures.

The fake server continues to reject any request that does not match an explicit route. The Admin route catalogue was expanded by static inspection of the existing app API calls, but it has not been proven exhaustive in a running browser. Any missed endpoint should be recorded through `window.__nestDemoIssues` and added as a fixture rather than allowed to reach the live API.

### Phase 2: host, exit and emergency behaviour

The host owns the warning banner, Exit control, loading/failure status, frame lifecycle, focus restoration and cleanup of `nest-demo-` IndexedDB databases. It closes on Done, Skip, close, Escape, Exit and the Android Back listener. The eight-second ready timeout displays the failure message while leaving the live app in place. Normal frame exits use an approximately 900 ms transition. The Real emergency path bypasses that animation: it opens the live SOS flow synchronously and exits the frame immediately.

Nurse **Real emergency** exits the practice frame and dispatches the live app’s `nest:open-sos` event. The existing SOS sheet opens with its normal cancellation countdown; the ordinary press-and-hold flow remains unchanged. Admin queue checking stays in the live parent app while practice is open. A known open non-test SOS case blocks starting a new practice tour; a queue check that is loading or fails is surfaced as a warning but does not block practice. The host bar reflects a newly observed live case and provides a route back to the live SOS console.

These behaviours have code and focused test coverage, but the Android Back listener, real browser timing, background notifications and emergency transition are NOT device-verified.

### Phase 3: shared tour engine

Added a shared route-aware tour runner. It supports sequential topic tours, action-driven advancement, route navigation, missing-target recovery, target outlining, Back/Next/Done, Skip, Stop and close. It filters topics and individual action steps by scopes, preserves superadmin handling, traps keyboard focus in the dialog, and uses reduced-motion-aware scrolling. Action targets and dialog controls have a 44 px minimum target size; the card uses responsive height limits and Nest design tokens.

### Phase 4: nurse guide

The nurse guide contains 13 topics: Today/visit list, visit details/arrival, active timer/leaving, notes/photos, care forms/signatures, documents, history, timesheets, mail, offline/sync, safety/SOS, profile/device settings and app/device help. Mail requires `mail:use`; SOS requires `sos:send`; all topics require `field:use`. Real app elements have `data-guide` anchors. The history and timesheet tours open and inspect a record; documents and sync have practical refresh/sync steps. The note/photo and care-form topics use a separate demo active visit so another tour does not consume their fixture.

### Phase 5: admin guide

Admin topics follow `ADMIN_NAV` and the existing `visibleNav` access rules. The article registry contains every navigation destination, and each destination other than Guide has a corresponding tour. The same superadmin and Settings visibility rules apply. Write-related tour steps carry their required scope; destructive actions include warnings and are not used as the generic safe action anchor. Admin coverage includes the operational, monitoring, safety, backup/retention, system, mail and website areas.

### Phase 6: tests and documentation

Added/updated repository tests for the guide gate, topic completeness, action navigation, missing anchors, scope filtering, host frame lifecycle, fake API rejections and the nurse SOS sheet event. Added an Admin fake API route smoke test for representative toured screens. Shared guide sources were synchronized to both apps; Admin shared locale sources were synchronized. `docs/STATE.md`, the Phase 0 acceptance note and this document record the new implementation and its limits.

## Checks recorded before the final follow-up

The following results belong to the Phase 6 base-repair snapshot, before the final test-source refinements documented below. They are historical results, not verification of the final follow-up archive.

| Check | Earlier recorded result |
|---|---|
| Repository Node test files (13 files run individually) | **79 tests, 0 failures**; the all-files glob hung under the aggregate runner, so each file was rerun separately |
| `node scripts/sync-guide.mjs` | **PASS: mirrors generated** |
| `node scripts/sync-admin-shared.mjs` | **PASS: 128 files synchronized** |
| `node scripts/sync-guide.mjs --check` | **PASS**: source and both app mirrors match |
| `node scripts/sync-admin-shared.mjs --check` | **PASS**: 128 files across 10 source groups match |
| `node scripts/generate-repo-map.mjs --check` | **PASS**: `docs/REPO_MAP.md` current |
| `git diff --check` | **PASS**: no whitespace errors |
| Changed/new TypeScript syntax transpilation | **PASS**: 61 files, 0 syntax diagnostics (not a semantic typecheck) |
| Nurse/Admin ESLint | **NOT RUN**: app dependencies are not installed |
| Nurse/Admin semantic TypeScript check | **NOT RUN**: app dependencies are not installed |
| Nurse/Admin Vitest | **NOT RUN**: app dependencies are not installed; added app Vitest tests are source only |
| Nurse/Admin Vite build | **NOT RUN**: app dependencies are not installed |
| Browser E2E, offline network-tab and WebView checks | **NOT RUN**: no installed app/browser/device acceptance environment |

A previous offline install attempt in the same workspace failed with `ENOTCACHED` for locked registry tarballs (`globals@17.13.0` in Nurse and `@capacitor/synapse@1.0.4` in Admin). Workspace Node was `v22.16.0`, below the engine declared by some pinned packages. No claim is made that app-level commands pass.

## Deviations, risks and remaining work

1. **Same-origin/no-sandbox security risk.** The replacement guide requires a same-origin iframe without a `sandbox` attribute. This lets frame JavaScript access its parent window and same-origin storage. The installed API/storage/device guards protect ordinary app paths; they are not a security boundary against malicious or compromised same-origin JavaScript. Security owner review is mandatory before production enablement. The guide's chosen model is followed here, and the risk is not silently hidden or “fixed” by reverting to the older sandbox model.
2. **Exhaustive fixture coverage is unverified.** Admin has many nested configuration/diagnostic actions. The fake server now covers the principal visible screens and API calls inspected in source; unlisted routes intentionally reject. A browser run of every visible nav destination is still required to find any remaining missing fixtures. Do not weaken unknown-route rejection to paper over a missing fixture.
3. **Unsaved-input detection remains unconditional, not state-aware.** Both Guide launchers now show a confirmation warning before entering practice. Cancel leaves the user on the current live screen. The prompt appears even when no form is dirty; it does not inspect form state or identify which fields are unsaved. A universal dirty-form registry remains future work.
4. **Device acceptance remains owner-owned.** Keep `desktopBrowser`, `phoneBrowser`, `androidNurse` and `androidAdmin` false in `DEMO_DEVICE_ACCEPTANCE`. The preview flag only enables preview builds; it is not release approval. No Android WebView, live network isolation, background notification, offline-start or Back-navigation acceptance is claimed.
5. **Tour anchor coverage is explicit in screen components.** AdminLayout no longer observes or queries the DOM to guess lists, records or actions. Page headings, list containers, selected demo records, real action buttons and confirmation controls declare their own `data-guide` values in the relevant screen/components. Action and dialog-action steps wait for user click/input/change. A missing target is reported by the tour and the user may continue. Verify every Admin route and actual target in a preview browser; source-level presence is not browser acceptance.

## Owner test sequence

1. Use Node satisfying the locked package engines (currently at least the package-declared Node 22 minor versions) and restore registry access. Run `npm ci` in both `nurse/` and `admin/`.
2. Run each app’s ESLint, semantic typecheck, Vitest suite, and `npm run build -- --mode preview`. Record every command and its output.
3. As a nurse with `field:use`, compare live Today against the practice Today screen. Capture side-by-side screenshots. Repeat the full tour, including mail with and without `mail:use`, and SOS with and without `sos:send`.
4. As an Admin superadmin, open every visible Guide topic and complete its tour. Capture live/demo screenshots for representative pages. Repeat as a read-only Admin and verify write actions are not taught or enabled without their scopes.
5. While admin practice is open, raise a real test SOS case in an approved test environment. Confirm the host bar reflects it, the user can leave practice, and the live SOS console opens. Confirm that a known open case blocks starting a new practice tour and an unreadable queue only warns.
6. Test all exits: Done, Skip, close, Escape from host and child, Exit, and Android Back. Confirm return to the same live route, no duplicate back navigation, focus restoration and deletion of all `nest-demo-` databases.
7. Use browser developer tools to verify that the iframe sends no live API, external, beacon, worker or WebSocket requests. Test offline launch and interaction on desktop, phone and both Android WebViews. Record screenshots, logs and the owner acceptance record for each environment.
8. Do not set any device acceptance flag true until the checks are independently reviewed and the same-origin trust risk is explicitly accepted.


## 2026-12-22 corrective repair for reported defects

The following corrections were applied after review of the Phase 6 archive:

1. **Admin tour runner import:** `admin/src/demo/main.tsx` now imports `GuideTourRunner` from `admin/src/shared/guide/TourRunner`, so React resolves from the Admin app's own dependency graph and its synchronized source mirror.
2. **Explicit Admin tour anchors:** removed AdminLayout's MutationObserver/query-selector heuristics that guessed the first list, first row and first button. Real screen components now mark their headings, lists, exact demo records, action controls and dialog confirmation controls with explicit `data-guide` attributes. The tour registry's action steps wait for user interaction rather than advancing merely because a target was highlighted. The Admin tour unit test was updated to assert the current alert action and scope. Not every route has yet been browser-exercised.
3. **Immediate Real emergency:** the host's emergency callback opens the live SOS flow first and exits practice through an immediate path that does not wait for the normal close animation. The usual exit animation remains for non-emergency exits. Browser/device timing remains NOT RUN.
4. **Unsaved-work warning before practice:** both Nurse and Admin Guide launchers call a shared confirmation helper. The user is warned to save live work; Cancel prevents the switch. This is an unconditional warning, not a dirty-form detector.

Repair verification: **test execution was intentionally NOT RUN for this follow-up**, at the owner's request. Test sources were reviewed and strengthened to cover actual Admin-local import resolution, exact fixture-row targeting, tour action interaction gates, synchronous emergency ordering and confirmation/cancel behaviour. Earlier repair notes record a per-file run of 79 tests, but that result predates the latest test-source refinements and is not presented as verification of this final archive. Guide mirrors are regenerated from the shared source. App ESLint, semantic TypeScript, app Vitest, Vite builds, browser flows and Android/WebView acceptance remain NOT RUN. All four `DEMO_DEVICE_ACCEPTANCE` flags remain false.


### Follow-up validation note (2026-12-22)

At the owner's request, no test runner was started for the final follow-up. The test cases were inspected and strengthened, but their results remain unverified in this archive. In particular, the regression test resolves the Admin tour import to the actual `admin/src/shared/guide/TourRunner.tsx` file instead of checking only a string; Admin tour tests require explicit list/work-area and action targets and a user interaction event; the DataTable test checks that only the named fictional row receives the record and open link anchors; the emergency test asserts the live SOS callback precedes immediate exit with no closing animation; and the confirmation helper tests both Cancel and Continue.

## 2026-12-22 corrective repair: four owner findings

- **Admin tour import:** `admin/src/demo/main.tsx` now imports `GuideTourRunner` from `admin/src/shared/guide/TourRunner.tsx`, not the monorepo root shared folder. The source regression test resolves the relative import and confirms the destination file exists.
- **Admin tour targets:** removed the `AdminLayout` DOM observer/query-selector heuristic. `PageHeader` marks only the actual page heading; its toolbar is no longer marked as a catch-all action. `DataTable` marks the configured list, exact `DEMO-` fixture row and primary record link. Custom care, settings, map, SOS, alert, timesheet, mail, content, billing, user and dialog controls carry explicit `data-guide` markers on the real control or record. Mail practice marks its selected message and exact primary Reply action; mail settings has a staged edit-then-save tour. Action steps wait for a click/input/change event. Unit and source-level regression tests cover the marker contract. Rendered-screen anchor coverage still requires owner browser acceptance for every route and scope preset.
- **Real emergency:** the host now calls the live SOS opener and invokes the immediate-exit path synchronously in the same click handler. Immediate exit does not set the closing-animation state or wait for the normal 900 ms transition. Normal Done/Skip/Exit flows retain the close animation. The host test asserts SOS callback ordering, immediate parent exit and absence of the closing state.
- **Unsaved live work:** both Guide launchers now call `confirmDemoSwitch` before setting the active practice tour. Cancel prevents switching; Continue starts practice. The prompt asks the user to save live work first. This is intentionally an unconditional warning, not a dirty-form detector: the application does not yet inspect every form for unsaved state.

**Verification policy for this corrective repair:** no test runner was started, at the owner's explicit request. Regression tests were written/updated and source-reviewed only; all their results are therefore **NOT RUN / unverified** in this archive. The non-test `git diff --check` and source mirror content comparison were performed. App semantic typecheck, lint, production builds, browser checks and Android/WebView acceptance remain NOT RUN. All device acceptance flags remain false. The same-origin iframe security risk already documented above remains open and production release remains NOT READY.


### Additional mail-tour fixture review (2026-12-22)

The four corrective findings also exposed incomplete fixtures behind two of the newly explicit Admin mail tours. `/mail/shared` now returns a fully shaped `DEMO-MAILBOX-001` with a member and assignable fictional users; the shared-mailbox tour asks the operator to select a member before enabling the Assign step. `/mail/settings` now returns typed editable `MailSetting` rows, and `/mail/usage` returns the shape consumed by the real settings screen. Practice PATCH/PUT/DELETE handlers update the in-memory settings and membership data instead of only returning a generic accepted response. A server regression test checks these response shapes and the staged mail tour has a runner test for change-then-save interaction. As requested, these tests have been written and reviewed but **NOT RUN**.

## 2026-12-22 corrective source review and fixture pass

This follow-up addresses the four reported defects and the additional source-level gaps found while reviewing the affected tour paths. It does not change the phase order or mark owner acceptance complete.

- **Admin runner resolution:** `admin/src/demo/main.tsx` now imports `GuideTourRunner` from `admin/src/shared/guide/TourRunner`, the Admin app-local generated mirror. The root `shared/guide` copy remains the canonical source and is mirrored by `scripts/sync-guide.mjs`.
- **Explicit Admin anchors:** removed AdminLayout's `MutationObserver` and its runtime guesses for the first list, first row and first action-shaped button. The shell no longer labels the entire `<main>` as a page target. Real page headings, list containers, exact fictional records, links and action/confirmation controls carry their own `data-guide` markers in the owning screen components. PageHeader only marks Refresh when a route opts in because it has no more task-relevant action. DataTable highlights only the exact configured fixture key.
- **Action-driven tours:** all Admin navigation entries except Guide have a route-specific tour definition in `admin/src/guide/tours.ts` (48 visible destination routes). Page/list/record waypoints are informational and can be advanced manually; action and dialog-action waypoints wait for click, input or change. The source test now asserts every action target has an interaction event, not just the first action in a route. The Careers, Applications and SMS tours have real record/detail/action/save sequences. Some tours are intentionally read-oriented where the visible control refreshes or filters rather than mutating a record.
- **Tour-step matching:** page copy was aligned with the actual marked control on the dashboard and relevant care, release, mail and settings routes. The App Releases selected-row key is `1`, matching the actual numeric `BuildRun.id`; a source test now verifies that only this row is marked as the Guide record.
- **Immediate emergency:** the host invokes the live emergency callback and then calls the immediate-exit path synchronously. This avoids the ordinary 900 ms close animation. Nurse opens the existing live SOS sheet by its `nest:open-sos` event, preserving the SOS sheet's cancellation window. Admin navigates to the live SOS console before practice is unmounted.
- **Switch warning:** every Nurse and Admin tour launch button now displays the same confirmation before setting the active tour. Cancel leaves practice unopened. This is a deliberate unconditional warning because the Guide route does not have a reliable cross-screen dirty-form registry; it does not detect or enumerate dirty inputs in forms that have already been unmounted. This limitation remains explicit.
- **Fixture corrections:** the Admin practice server now serves typed vacancy and applicant detail records, uses distinct endpoint shapes for build versions and build runs, returns 404 for an unknown applicant message preview, and uses the correct numeric ID for the selected build row. The SMS settings GET now has one authoritative route (a stale duplicate was removed), and care-settings PUT operations update the demo settings and the SMS snapshot in memory. An identical duplicate client-place POST route was removed. Unknown routes continue to fail closed.
- **Demo identity consistency:** the nurse record and detail profile use `DEMO-USER-003`, distinct from the demo administrator `DEMO-USER-001`, so the Admin nurse-detail route cannot accidentally resolve the administrator identity.

### Test-source quality and execution policy

Regression tests were added or strengthened for the Admin-local import, the absence of runtime target guessing, route/anchor and interaction-step coverage, exact DataTable fixture-key selection, real emergency call order, the confirm/cancel flow, typed careers/applicant fixtures, the SMS setting update flow, and rejection of an unknown applicant message route. These tests were reviewed as source but **NOT RUN**, at the owner's explicit request. This statement supersedes any earlier test results for the current corrective snapshot; historical test results above refer only to earlier snapshots.

### Non-test checks

The following source synchronization and repository consistency commands were run after the source changes:

| Command | Result |
|---|---|
| `node scripts/sync-guide.mjs --check` | PASS |
| `node scripts/sync-mail-rich.mjs --check` | PASS |
| `node scripts/sync-admin-shared.mjs --check` | PASS, 128 files across 10 source groups |
| `node scripts/generate-repo-map.mjs --check` | PASS |
| `git diff --check` | PASS |

No test suite, app lint, semantic typecheck, application build, browser E2E or Android/device check was run for this corrective snapshot. Release remains NOT READY until the owner restores dependencies, executes app-level checks and accepts the desktop, phone and Android behaviour. The same-origin/no-sandbox security review remains mandatory.

## Sealed practice frame

Practice now runs in a frame with `sandbox="allow-scripts"`. Re-run every tour on each device,
including ones ticked before this change. Check keyboard use of the tour card and an offline
start in the Android apps. In a browser, practice needs a connection.
