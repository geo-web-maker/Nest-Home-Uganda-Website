/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
/** True when the page has its own dialog open, so Escape belongs to that dialog. */
export function hasOpenDialog(doc: Document | null | undefined): boolean {
  return Boolean(doc?.querySelector('[role="dialog"]:not(.nest-guide-tour__card), [role="alertdialog"], dialog[open]'));
}
