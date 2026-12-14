import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { cx } from '@shared/lib/cx';
import { BackButton } from './BackButton';
import styles from './DetailStage.module.css';

interface DetailStageProps {
  onBack: () => void;
  backLabel?: string;
  /** `form` (about 640px) for short forms, `wide` (about 1024px) for two-column forms, `full` to fill the page. */
  width?: 'form' | 'wide' | 'full';
  className?: string;
  children: ReactNode;
}

/**
 * The detail view of a list page: Back at the top, then the content at a readable width.
 * While it is on screen the page hides its list (at every width), so the detail never opens
 * below the fold. It scrolls itself to the top when it appears.
 *
 * The page hides its own overview with `.detailMode` on its root, e.g.
 * `.page.detailMode .overview { display: none; }`, with no media query.
 */
export function DetailStage({ onBack, backLabel = 'Back', width = 'form', className, children }: DetailStageProps) {
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // jsdom and a few embedded webviews have no scrollIntoView.
    root.current?.scrollIntoView?.({ block: 'start' });
  }, []);
  return (
    <div ref={root} className={cx(styles.stage, className)} data-width={width}>
      <BackButton onClick={onBack} label={backLabel} />
      <div className={styles.body}>{children}</div>
    </div>
  );
}
