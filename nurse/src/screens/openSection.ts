/**
 * Opens and scrolls to a profile section. A plain #hash link only scrolls: it does not open a
 * closed <details>, so a shortcut to "Permissions help" or "Device details" looked dead.
 * Returns false when the section is not on the page.
 */
export function openSection(id: string, root: Document = document): boolean {
  const target = root.getElementById(id);
  if (!target) return false;
  const details = target instanceof HTMLDetailsElement ? target : target.querySelector('details');
  if (details) details.open = true;
  const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  details?.querySelector('summary')?.focus({ preventScroll: true });
  return true;
}
