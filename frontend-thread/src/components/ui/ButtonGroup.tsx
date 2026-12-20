import type { ReactNode } from 'react';
import styles from './ButtonGroup.module.css';

interface ButtonGroupProps {
  children: ReactNode;
  align?: 'start' | 'end' | 'center';
  /** No space above. Use it only when the parent already provides the gap (a flex or grid `gap`). */
  flush?: boolean;
  /** Buttons are full width and stack on a phone. */
  stack?: boolean;
  className?: string;
}

/** The one row for related buttons on the public site: one gap, wrapping, and space above it. Never place a bare Button under text. */
export function ButtonGroup({ children, align = 'start', flush = false, stack = false, className }: ButtonGroupProps) {
  const classes = [styles.group, flush ? styles.flush : styles.space, align === 'end' && styles.end, align === 'center' && styles.center, stack && styles.stack, className].filter(Boolean).join(' ');
  return <div data-button-group className={classes}>{children}</div>;
}
