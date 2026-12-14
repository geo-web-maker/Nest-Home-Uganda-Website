import type { ReactNode } from 'react';
import { BackButton } from './BackButton';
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
}

/** Admin page title row (spec 4.19). Renders the page's one h1. */
export function PageHeader({ title, subtitle, actions, onBack, backLabel }: PageHeaderProps) {
  return (
    <div className={styles.header}>
      {onBack && <div className={styles.back}><BackButton onClick={onBack} label={backLabel} /></div>}
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
