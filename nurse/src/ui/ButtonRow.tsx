import type { ReactNode } from 'react';

type Props = {
  children: ReactNode;
  /** No space above. Use it only when the parent already provides the gap (a grid or flex `gap`). */
  flush?: boolean;
  /** Buttons stack full width. Most nurse screens want this on a phone, so it is the default. */
  stack?: boolean;
  align?: 'start' | 'end';
  className?: string;
};

/**
 * The one row for related pill buttons: one gap, wrapping, and space above it. Never place a bare
 * PillButton straight under text; put it in this row (docs/UI_RULES.md). Admin and the public site use ButtonGroup.
 */
export function ButtonRow({ children, flush = false, stack = true, align = 'start', className = '' }: Props) {
  const classes = ['mk-btnrow', flush ? 'mk-btnrow--flush' : '', stack ? 'mk-btnrow--stack' : '', align === 'end' ? 'mk-btnrow--end' : '', className].filter(Boolean).join(' ');
  return <div data-button-row className={classes}>{children}</div>;
}
