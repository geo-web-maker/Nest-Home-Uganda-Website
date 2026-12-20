/** Published release policies grow forever, so the list shows a few at a time. */
export const POLICY_PAGE_SIZE = 10;
export const NOTES_PREVIEW_CHARS = 120;

/** The rows of a 1-based page. A page past the end clamps to the last page. */
export function pageOf<T>(items: readonly T[], page: number, size = POLICY_PAGE_SIZE): T[] {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return items.slice((current - 1) * size, current * size);
}

/** One short line of release notes for the table. The full text stays in the cell's title. */
export function clipNotes(notes: string | null | undefined, max = NOTES_PREVIEW_CHARS): string {
  const flat = (notes ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return '—';
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}
