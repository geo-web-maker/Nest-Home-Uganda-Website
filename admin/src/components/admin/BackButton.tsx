import { Button } from '@shared/components/ui/Button';
import styles from './BackButton.module.css';

interface BackButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

/**
 * A compact, touch-friendly return action for detail views. It shows only an arrow; the label is still the
 * accessible name and the hover tooltip, so screen readers hear where it goes.
 */
export function BackButton({ onClick, label = 'Back', className }: BackButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="compact"
      className={[styles.back, className].filter(Boolean).join(' ')}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <svg aria-hidden="true" className={styles.arrow} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </Button>
  );
}
