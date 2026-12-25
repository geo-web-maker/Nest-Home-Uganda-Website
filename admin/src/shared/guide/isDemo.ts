/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
/** Demo mode is tied to the named same-origin frame, not a query parameter. */
export function isDemo(): boolean {
  return typeof window !== 'undefined' && window.parent !== window && window.name === 'nest-demo';
}

/** Shown in practice where a real image would load. An image tag does not use fetch, so the fake server cannot answer it. */
export const DEMO_IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#e5e5e5"/><text x="160" y="125" font-family="sans-serif" font-size="16" text-anchor="middle" fill="#555">Practice image</text></svg>')}`;
