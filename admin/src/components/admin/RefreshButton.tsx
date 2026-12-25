import styles from './RefreshButton.module.css';

interface RefreshButtonProps {
  onClick: () => void;
  /** Spins the icon and blocks clicks while the reload is in flight. */
  loading?: boolean;
  disabled?: boolean;
  /** Spoken name. Defaults to "Refresh". */
  label?: string;
  /** Marks this refresh control as the explicit action target for a Guide tour. */
  guideAction?: boolean;
}

/**
 * The one Refresh control for admin pages: an icon button, always the last item at the top right of
 * the page header. Pages pass `onRefresh` to PageHeader instead of drawing their own.
 */
export function RefreshButton({ onClick, loading = false, disabled = false, label = 'Refresh', guideAction = false }: RefreshButtonProps) {
  return (
    <button
      type="button"
      className={styles.button}
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={label}
      aria-busy={loading || undefined}
      title={label}
      data-refresh-button
      data-guide={guideAction ? 'admin.action' : undefined}
    >
      <svg className={loading ? `${styles.icon} ${styles.spin}` : styles.icon} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5" />
        <path d="M4 4v4.5h4.5" />
        <path d="M4 13a8 8 0 0 0 14.3 4.6L20 15.5" />
        <path d="M20 20v-4.5h-4.5" />
      </svg>
    </button>
  );
}
