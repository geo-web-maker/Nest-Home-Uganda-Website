import type { ReactNode } from 'react';
import { BackButton } from './BackButton';
import { RefreshButton } from './RefreshButton';
import styles from './PageHeader.module.css';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Buttons or links on the right; they wrap below the title on a phone. */
  actions?: ReactNode;
  /** On a detail page: shows Back at the top left, above the title. Every detail page uses this one placement. */
  onBack?: () => void;
  /** Say where Back goes, e.g. "Back to clients". */
  backLabel?: string;
  /** Reload handler. Shows the standard icon-only Refresh as the last item at the top right. */
  onRefresh?: () => void;
  /** True while the reload runs: the icon spins and the button is blocked. */
  refreshing?: boolean;
  /** Blocks Refresh while something else is busy, such as an unsaved form being saved. */
  refreshDisabled?: boolean;
  /** Whether the Refresh control is the action target when the page has no better action. */
  guideRefreshAction?: boolean;
}

/** Admin page title row (spec 4.19). Renders the page's one h1. */
export function PageHeader({ title, subtitle, actions, onBack, backLabel, onRefresh, refreshing, refreshDisabled, guideRefreshAction = false }: PageHeaderProps) {
  return (
    <div className={styles.header} data-page-header>
      {onBack && <div className={styles.back}><BackButton onClick={onBack} label={backLabel} /></div>}
      <div className={styles.text}>
        <h1 className={styles.title} data-guide="admin.page">{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {(actions || onRefresh) && (
        <div className={styles.actions}>
          {actions}
          {onRefresh && <RefreshButton onClick={onRefresh} loading={refreshing} disabled={refreshDisabled} guideAction={guideRefreshAction} />}
        </div>
      )}
    </div>
  );
}
