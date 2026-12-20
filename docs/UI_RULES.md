# UI rules for actions and navigation

Short rules for anyone, human or AI, who adds or changes buttons. They sit beside `docs/UI_REFERENCE_GUIDE.md` (what each screen looks like) and `docs/BRANDING_RULES.md`.

## The rules

1. **One primary action per view.** It is the filled button. Everything else is an outline button.
2. **No more than three buttons together.** That means one primary and at most two secondary actions in the same row or group. More choices at once slow people down and make touch targets easy to miss.
3. **Put the rest under "More".** Use `MoreActions` (`admin/src/components/admin/MoreActions.tsx`). It opens in place, so a table cell, a card or a scrolling box can never clip it.
4. **Destructive actions live under "More", last, in the danger style.** Never put Delete or Remove beside the primary action.
5. **Keep the most common action visible.** Rows in a list show the action people use most (for example "Details") and nothing rarer.
6. **Name actions with a verb and an object.** Write "Change supervisor", not "Supervisor". A menu item must make sense without the column it sits in.
7. **Touch targets are at least 44 px.** Use the shared `Button`. Do not draw your own, except the map toggle already listed in `shared-components.test.ts`.
8. **Choices are not actions.** Four options for one setting (draw, fingerprint, password, thumbprint) are a segmented control or radio group. They are not counted by the three-button rule.
9. **Show only what applies.** Hide or disable actions that are not possible in the current state, and say why when it is not obvious.

## Space above a row of buttons

Paragraphs and headings have no margin, so a bare button placed under text touches it. Never place a bare `Button` or `PillButton` straight under text, a list or a fieldset. Put it in the one shared row:

- Admin, shared dialogs and the public site: `ButtonGroup` (`frontend/src/components/dialogs/ButtonGroup.tsx`). It adds space above whenever something comes before it.
- Nurse: `ButtonRow` (`nurse/src/ui/ButtonRow.tsx`), same rule for `PillButton`.
- If the parent already spaces its children with a `gap`, pass `flush` so the two never add up.
- `stack` makes the buttons full width on a phone (`ButtonRow` does this by default).
- `spaced` on `ButtonGroup` is deprecated. Space above is now the default.

`node scripts/audit-button-clusters.mjs --check-bare docs/bare-buttons.baseline.json` fails CI when a button sits under text outside a row. The baseline is empty. Do not add to it; wrap the button instead.

## Refresh

Refresh is an icon-only button, the last item at the top right of the page header. Pages pass `onRefresh` (and `refreshing`) to `PageHeader`; inside a card or section use `RefreshButton`. Never draw a text "Refresh" button. `page-contract.test.ts` fails if one appears.

## Space under the page title

`PageHeader` adds 16px below itself. A page that lays its children out with a grid `gap` sets `--page-header-gap: 0px` on its `.page` rule, so the two never add up.

## Using MoreActions

```tsx
<ButtonGroup size="compact">
  <Button variant="outline" onClick={openDetails}>Details</Button>
  <MoreActions
    actions={[
      { label: 'Reset password', onSelect: resetPassword },
      { label: 'Delete', danger: true, onSelect: confirmAndDelete },
    ]}
  />
</ButtonGroup>
```

Outside a `ButtonGroup`, pass `size="compact"` or `size="control"` so the toggle matches its neighbours. It renders nothing when `actions` is empty, so conditional actions need no wrapper check.

## How the rule is enforced

`node scripts/audit-button-clusters.mjs` finds groups of more than three buttons that are visible together. It understands `&&`, `a ? b : c` and `screen === 'x'` branches, so buttons that never show together are not counted.

- `node scripts/audit-button-clusters.mjs` prints the groups.
- `node scripts/audit-button-clusters.mjs --check docs/button-clusters.baseline.json` fails if a group is not on the reviewed list. CI runs this.
- After you fix or knowingly accept a group, regenerate the list with `--write-baseline docs/button-clusters.baseline.json` and add the reason to the table below.

## Accepted exceptions

| File | Why it stays |
| --- | --- |
| `admin/src/guide/guide.tsx`, `nurse/src/guide/guide.tsx` | Tour controls: two low-emphasis text links plus Back and Next. |
| `nurse/src/features/careforms/SignatureMethodPicker.tsx` | One choice with four options, not four actions (rule 8). |
| `shared/mail-rich/react/MessageActionBar.tsx` | Icon toolbar. Which buttons show depends on the message state. |
| `frontend/src/features/dev/DesignPage.tsx`, `frontend-thread/src/features/dev/DesignPage.tsx` | Developer showcase of every button variant. |
| `admin/src/features/admin/diagnostics/TestClientPanel.tsx` | Developer-only diagnostics. The buttons are in two pairs with a number field between them. |
