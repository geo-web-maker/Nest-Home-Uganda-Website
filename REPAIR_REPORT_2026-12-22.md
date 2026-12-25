# Targeted repair report - 2026-12-22

## Scope
Changes were made from the supplied `nest-practice-fixed-patched.zip` and `nest-test-output.txt`. No tests, builds, lint commands, or typechecks were run, as requested. The owner is running verification locally.

## Changes made

### Admin
- Made `friendlyError` inspect API error fields structurally instead of relying on `instanceof ApiError`. This avoids runtime failures when tests or consumers partially mock the API module while preserving status-based user messages.
- Changed the mail error-details toggle to the shared `Button` component and made its technical-detail extraction tolerate API-shaped errors without requiring the mocked class export.
- Replaced raw content export selection buttons with shared `Button` controls.
- Replaced the content import progress overlay's hand-built dialog with the shared `Modal` component.
- Replaced raw import review selects with the shared `Field` component.
- Replaced applicant workflow checkbox labels with the shared `Checkbox` component.
- Made applicant notifications and nurse-account creation opt-in by default. The update request now sends notification/account fields only when the user explicitly opts in.
- Renamed the note action to "Add note" to distinguish it from the main review save action.
- Removed obsolete `admin-spacing.css` rules that contradicted the shared ButtonGroup spacing contract.
- Removed a raw error-message ternary from the map location permission handler.
- Made report, care-document, billing amount, feedback date, and shared table rendering safer when demo/API fixtures omit optional fields. Added a first-visible-record fallback for practice-tour record anchors when a fixture does not contain the designated sample ID, and equivalent first-row action anchors for care client/nurse/visit actions.
- Kept the backup permission explanation as one contiguous text string for accessible matching.
- Adjusted readiness number validation so custom validation can report a visible error rather than being blocked by browser-native min/max validation; clarified the notice-version field label.

### Nurse
- Changed mail error-detail toggles to the shared `PillButton` component.
- Changed weak-password validation to run before minimum-length validation, so known common passwords receive the intended warning.
- Changed the password visibility control's accessible label to avoid colliding with the password field label.
- Added explicit practice-tour safety wording to the Guide centre.
- Made the encrypted mail read-cache write best-effort, so IndexedDB closing/unavailability cannot create an unhandled rejection during screen teardown.
- Caught background mail queue persistence failures and surfaced the existing safe-storage message rather than leaving fire-and-forget promises unhandled.

## Not verified / remaining work
- Tests, lint, typecheck, production builds, browser checks and backend checks were NOT RUN.
- The supplied log still indicates route-by-route practice-tour anchor gaps, especially data requests, flags/photos confirmation flows, release build actions, backup page gating and cross-app-auth heading duplication. Some generic list/record anchors were improved, but these route-specific flows still need local test feedback after this patch.
- The nurse shared-guide construction contract still reports raw buttons and hand-built modal markup in `shared/guide/DemoHost.tsx` and `TourRunner.tsx`; those components were not rewritten in this pass because they implement the isolated practice host and runner's focus/exit controls, and a safe migration needs to preserve their keyboard and host lifecycle behaviour.
- Any remaining test failures should be assessed against the actual local output after these source changes. Do not treat the earlier test counts as current results.
