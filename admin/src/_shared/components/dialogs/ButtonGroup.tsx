/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import type { ReactNode } from 'react';
import { ButtonSizeProvider } from '../ui/Button';
import type { ButtonSize } from '../ui/Button';
import { cx } from '../../lib/cx';
import styles from './ButtonGroup.module.css';

interface ButtonGroupProps {
  children: ReactNode;
  /** `compact` for actions inside a table row or card, `control` for form and dialog footers. */
  size?: Extract<ButtonSize, 'control' | 'compact'>;
  align?: 'start' | 'end';
  /**
   * No space above. Use it only when the parent already provides the gap (a flex or grid `gap`, or
   * a header row), so the two never add up. The default is space above whenever something comes before the row.
   */
  flush?: boolean;
  /** Buttons are full width on a phone and stack. Use it for the main actions of a panel or a card. */
  stack?: boolean;
  /** @deprecated Space above is now the default. Kept so older call sites keep their margin even as the first child. */
  spaced?: boolean;
  className?: string;
}

/**
 * The one row for related buttons: one gap, one size, one wrapping rule, and space above it.
 * Never place a bare Button straight under text; put it in this row (docs/UI_RULES.md).
 */
export function ButtonGroup({ children, size = 'control', align = 'start', flush = false, stack = false, spaced = false, className }: ButtonGroupProps) {
  return (
    <div
      data-button-group
      className={cx(styles.group, align === 'end' && styles.end, flush ? styles.flush : styles.space, spaced && !flush && styles.spaced, stack && styles.stack, className)}
    >
      <ButtonSizeProvider value={size}>{children}</ButtonSizeProvider>
    </div>
  );
}
