import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '@shared/components/ui/Button';
import { cx } from '@shared/lib/cx';
import styles from './MoreActions.module.css';

export interface MoreAction {
  label: string;
  onSelect: () => void | Promise<void>;
  /** Destructive actions (delete, remove) are drawn in the danger style. They always live in "More", never beside a primary action. */
  danger?: boolean;
  disabled?: boolean;
}

interface MoreActionsProps {
  actions: readonly MoreAction[];
  /** Text of the toggle button. */
  label?: string;
  /** Button size for the toggle and the items. Leave unset inside a ButtonGroup, which already sets it. */
  size?: 'control' | 'compact';
  className?: string;
}

/**
 * The "More" end of a row of actions: keep one primary and at most two secondary buttons visible, and put the
 * rest here (docs/UI_RULES.md). It opens in place, below its button, as a stacked list. It does not float over
 * the page, so a table cell, a card or a scrolling container can never clip it.
 *
 * Renders nothing when there is nothing to show, so callers can pass conditional actions without a wrapper check.
 */
export function MoreActions({ actions, label = 'More', size, className }: MoreActionsProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapper = useRef<HTMLDivElement | null>(null);

  if (actions.length === 0) return null;

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) wrapper.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation(); // do not also close a dialog or drawer this sits in
    close(true);
  }

  return (
    // The keydown handler only listens for Escape bubbling up from the buttons inside; the wrapper itself is not interactive.
    <div ref={wrapper} className={cx(styles.more, className)} onKeyDown={onKeyDown}>
      <Button type="button" variant="outline" size={size} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((value) => !value)}>
        {label}
      </Button>
      {open && (
        <div id={panelId} role="group" aria-label={`${label} actions`} className={styles.panel}>
          {actions.map((action) => (
            <Button
              key={action.label}
              type="button"
              variant={action.danger ? 'danger-outline' : 'outline'}
              size={size}
              disabled={action.disabled}
              onClick={() => {
                close(false);
                void action.onSelect();
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
