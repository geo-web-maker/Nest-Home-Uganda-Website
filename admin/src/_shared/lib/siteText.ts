/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import i18n from 'i18next';

/** Placeholder copy that must never replace real text. */
const PLACEHOLDERS = new Set(['', 'client to supply']);

/**
 * Apply admin-edited copy over the built-in English text.
 * Keys are `<namespace>.<path>` (for example `site.about.title`). Blank values are skipped
 * so clearing a field in the admin restores the built-in text after the next reload.
 */
export function applyTextOverrides(overrides: Record<string, string> | undefined): void {
  if (!overrides) return;
  for (const [key, value] of Object.entries(overrides)) {
    const dot = key.indexOf('.');
    if (dot < 1 || typeof value !== 'string' || PLACEHOLDERS.has(value.trim().toLowerCase())) continue;
    i18n.addResource('en', key.slice(0, dot), key.slice(dot + 1), value);
  }
}

/** A real (non-placeholder) string from settings, or undefined. */
export function realText(value: unknown): string | undefined {
  return typeof value === 'string' && !PLACEHOLDERS.has(value.trim().toLowerCase()) ? value.trim() : undefined;
}
