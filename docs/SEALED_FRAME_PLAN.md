# Sealed practice frame: step plan

## Goal
Run practice in an iframe with `sandbox="allow-scripts"`, so it cannot reach the
signed-in app. The screens and tours stay as they are. Only the build, startup and
host-to-frame messages change.

## Known so far (desktop Chrome unless stated)
- A real admin screen passed in a sealed frame on one Android phone, online and offline.
- All 48 admin screens and 13 nurse tours opened sealed with no errors. Tour steps
  were not completed.
- The frame must load ONE classic script (IIFE, `inlineDynamicImports`), not modules.
- The first import must install an in-memory `indexedDB` (`fake-indexeddb`) and then
  `installGuards`, before any app module. See `admin/trial/sealed.ts` on the
  `practice-trial` branch.
- `virtual:pwa-register/react` needs a stub in the practice build.
- Fonts are inlined, so the security headers need `font-src 'self' data:`.
- In a browser, a sealed frame does not load offline (the service worker does not serve it).

## Rules for every step
- Work on branch `sealed-frame`, never directly on `main`.
- One step per chat. Deliver a zip of changed files and one command that saves
  results to a `.txt` file. The owner runs it (fish shell). Commit only when it passes.
- Edit shared guide code in `shared/guide`, then run `node scripts/sync-guide.mjs`.

## Steps

### 1. Admin practice bundle (built, awaiting the owner's run)
Source is `admin/practice/`. `admin/vite.config.ts` builds it after the app.
Add `practice.html` and a practice build to `admin`, run as part of `npm run build`,
so web updates and the APK include it. Add `font-src` to the headers in
`admin/vite.config.ts` and `admin/public/_headers`.
Done when: typecheck, lint, tests and build pass, and `dist/` holds the practice files.

### 2. Nurse practice bundle (built, awaiting the owner's run)
`scripts/check-bundle-size.mjs` runs on `nurse/dist` in CI and will count the practice
files. Exclude them or agree a budget with the owner.
The same for `nurse`, including its headers (`nurse/vite.config.ts`,
`nurse/public/_headers`, `nurse/vercel.json`).
Done when: the same checks pass for nurse.

Note: the nurse app (without practice files) measured 405903 gzipped bytes against the 368640 budget
before this step. The owner raised the limit to 420 KB on 2026-12-26.

### 3. Messages that work sealed or not (built, awaiting the owner's run)
The frame side needed no change: it already reports Escape, and its origin checks work when sealed.
Files: `shared/guide/protocol.ts`, `DemoHost.tsx`, both `src/demo/main.tsx`.
The host accepts the frame by its window and session, allowing origin `"null"`.
It posts to the frame with `"*"` (the message holds no secrets). Escape is reported
by the frame; the host stops reading `contentDocument`.
Done when: all tests pass and practice behaves as before.

### 4. Switch on the seal (the only step users notice; built, awaiting the owner's run)
`DemoHost.tsx`: add `sandbox="allow-scripts"` and load `practice.html`. Check focus: a sealed frame
cannot take focus on its own, so test the tour card with a keyboard. In a browser
with no connection, say that practice needs one. Update the tests that require no
sandbox (`scripts/__tests__/demo-frame-policy.test.mjs`,
`guide-demo-gate.test.mjs`, `shared/guide/__tests__/DemoHost.test.tsx`) and the docs.
Done when: all tests pass and practice opens in both apps.
To undo: revert this one commit.

Note: `npm run dev` will not serve the practice bundle unless step 1 handles it.
Test with a build and `npm run preview -- --mode preview`.

### 5. Device checks (owner)
Both apps: desktop browser, phone browser, Android, including an offline start on
Android and delivery by web update. Include the oldest staff phone. Re-run every
tour even if it was ticked before this change.

## Decision point
If the sealed frame cannot pass step 5 in time, ship version one without step 4 and
record the risk acceptance in `docs/DEMO_PHASE1_6_ACCEPTANCE.md`.
