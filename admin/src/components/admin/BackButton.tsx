import { Button } from '@shared/components/ui/Button';
import styles from './BackButton.module.css';

interface BackButtonProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

/** A compact, touch-friendly return action for detail views. */
export function BackButton({ onClick, label = 'Back', className }: BackButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="compact"
      className={[styles.back, className].filter(Boolean).join(' ')}
      aria-label={label}
      onClick={onClick}
    >
      <span aria-hidden="true" className={styles.arrow}>‹</span>
      <span>{label}</span>
    </Button>
  );
}
