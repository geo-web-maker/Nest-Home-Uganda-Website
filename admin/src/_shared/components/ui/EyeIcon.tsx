/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
/** Eye (show) or eye with a slash (hide). Decorative: the button around it carries the label. */
export function EyeIcon({ off = false, size = 20 }: { off?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off ? <path d="M4 4l16 16" /> : null}
    </svg>
  );
}
