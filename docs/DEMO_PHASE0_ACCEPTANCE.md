# Demo practice: Phase 0 acceptance and risk record

> **Status note:** This file records the original Phase 0 hand-back and preserves its historical “not completed in Phase 0” list. Phases 1–6 have since received a best-effort source implementation. The current consolidated status, remaining limitations and owner acceptance plan are in [`DEMO_PHASE1_6_ACCEPTANCE.md`](./DEMO_PHASE1_6_ACCEPTANCE.md).

Phase 0 replaces the separate illustrated demo pages with the actual nurse and admin apps, mounted inside a host-owned practice frame. The demo is the real app running on fake data. This document describes the new architecture and records checks that still require the owner.

## Implemented in Phase 0

- Both app HTML documents load `src/entry.ts`. The entry checks `isDemo()` before importing the ordinary live application module.
- A demo frame is recognised only when `window.parent !== window && window.name === 'nest-demo'`. The query parameter selects the initial route only; it is not the security check.
- The host opens `/?demo=1` in a same-origin iframe named `nest-demo`. The host owns the visible `DEMO DATA - not live records` banner, Exit and any live emergency handoff control.
- The initial frame message contains a random session value. Both directions validate the exact message source, same origin, source marker and session. The host closes the frame if it does not receive a valid `ready` and `tour-started` handshake within 8 seconds.
- Demo boot installs guards before importing the application screen. The fake `fetch` returns real `Response` objects for explicitly supported fixtures. Unknown routes and non-API fetches are recorded in `window.__nestDemoIssues` and rejected; the fetch implementation never forwards a request to the network.
- XHR, WebSocket, EventSource, workers, BroadcastChannel and `sendBeacon` are blocked. Local/session storage and cookies are frame-local in-memory replacements. IndexedDB names are prefixed with `nest-demo-`; the host attempts to delete those databases on exit. Cache Storage, service-worker registration, geolocation, media devices, credentials, clipboard and Capacitor/native bridges are blocked or unavailable.
- The frame adds a `connect-src 'none'` meta CSP. The app response headers keep `frame-ancestors 'self'`.
- Nurse demo data seeds the real offline data tables and care-form caches using `DEMO-` references, fictional names and `.invalid` email values. The actual Today screen is rendered. Admin uses its actual `AdminApp`, auth context and Clients workspace with fixture responses for `/admin/care/clients`.
- The preview flag is explicit: `VITE_DEMO_PREVIEW=true` is read only when Vite mode is `preview`. Only nurse Today and admin Clients launch in this phase. Full tour buttons remain disabled. Admin practice is blocked when an open live SOS case is known; an unverified queue displays a warning but does not block practice.
- All four `DEMO_DEVICE_ACCEPTANCE` values remain false. Device acceptance is the owner's responsibility.

## Important security deviation and risk

The uploaded replacement guide explicitly changes the former design from an opaque-origin sandboxed iframe to a same-origin iframe with no `sandbox` attribute. This makes same-origin routing and app reuse possible, but it also means the code executing in the frame can access the parent window and same-origin DOM/storage. The guards isolate the ordinary app APIs used by these screens; they are not a browser security boundary against malicious or compromised JavaScript in the frame. This is a material security reduction compared with the old sandbox design. It is documented rather than silently reversed because the uploaded guide says the same-origin no-sandbox architecture is the required design.

The frame guard does not make arbitrary JavaScript safe. Before production enablement, the owner/security reviewer should decide whether the product accepts this same-origin trust model. If not, the guide's architecture must be revised to use a robust separate-origin boundary or a sandbox-compatible app architecture.

## Not completed in Phase 0

- Fixtures for screens beyond nurse Today and admin Clients. These belong to Phase 1.
- Animated transitions, tour-driven Done/Skip/close flows, and verification that Android Back does not conflict with either app’s own Back listeners. A basic host Android Back listener is present but has not been verified in a WebView. The nurse one-tap SOS-to-live-sheet transition also belongs to Phase 2 and is not complete.
- Tour engine, step controls, anchors and complete topic tours. These belong to Phases 3 to 5.
- Full device/network acceptance. The owner must verify actual browser and Android behaviour; this environment cannot certify offline operation or native WebView behaviour.
- Admin's live SOS polling and host-bar handoff for a newly opened case remain dependent on Phase 2. The Clients demo only refuses to start when an open live SOS case is already known. The nurse host emergency button currently returns to the live app and focuses the SOS control; it does not yet open the live SOS sheet or reproduce the press-and-hold/cancel-countdown state. The live app remains available outside the practice frame.

## Owner test record

Complete this record for each environment only after a physical/manual check:

```text
Environment:
Device / OS / Browser or WebView:
App build ID / APK version:
Date and timezone:
Tester:
Independent reviewer:
Real screen matches live screen: PASS / FAIL
Only fixture data visible: PASS / FAIL
Frame handshake and same-origin checks: PASS / FAIL
No live API/network request from demo: PASS / FAIL
Demo IndexedDB isolated and cleared: PASS / FAIL
Offline start: PASS / FAIL / NOT TESTED
Exit and return to previous route: PASS / FAIL
Android Back returns to previous route without duplicate app navigation: PASS / FAIL / NOT TESTED
Emergency handoff: PASS / FAIL / NOT TESTED
Evidence location:
Outstanding defects:
Reviewer approval:
```

## Preview instructions

Build the app with Vite mode `preview` (for example, from the app directory run `npm run build -- --mode preview`). The committed `.env.preview` enables the Phase 0 preview launchers. A normal production build keeps practice disabled because all owner acceptance values remain false.

## Workspace verification (2026-12-21)

- `node --test scripts/__tests__/*.test.mjs`: **PASS**, 74 tests, 0 failures.
- `node scripts/sync-guide.mjs --check`: **PASS**.
- `node scripts/sync-admin-shared.mjs --check`: **PASS**, 128 files across 10 source groups.
- `node scripts/generate-repo-map.mjs --check`: **PASS**, the committed repository map is current.
- TypeScript/TSX syntax transpilation with the globally installed TypeScript compiler: **PASS**, 56 changed files, 0 syntax diagnostics. This is syntax-only, not semantic typechecking.
- `git diff --check`: **PASS**.
- `npm ci --offline --ignore-scripts --no-audit --no-fund` in both `nurse/` and `admin/`: **BLOCKED**, exit 1 with `ENOTCACHED` because the required `globals@17.13.0` and `@capacitor/synapse@1.0.4` tarballs are not in the local npm cache. The workspace Node version is `v22.16.0`; some lockfile packages declare Node `>=22.19.0` or `^22.22.2`.
- App ESLint, semantic TypeScript checks, Vitest suites, Vite production builds, browser/offline checks and Android/WebView checks: **NOT RUN** because dependency installation is blocked and no browser/device acceptance environment is available here.

The completed source change is not a release approval. The same-origin/no-sandbox trust risk described above, app-level checks, and owner device acceptance remain open.
