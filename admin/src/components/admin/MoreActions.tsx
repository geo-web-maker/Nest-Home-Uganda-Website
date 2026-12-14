import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, KeyboardEvent } from 'react';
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

type MenuPosition = { top: number; right: number };

/** An overlay menu that never changes the height or width of the action row. */
export function MoreActions({ actions, label = 'More', size, className }: MoreActionsProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition>({ top: 0, right: 12 });
  const panelId = useId();
  const wrapper = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const trigger = wrapper.current?.querySelector<HTMLButtonElement>('button[aria-expanded]');
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      setPosition({ top: Math.min(rect.bottom + 8, window.innerHeight - 120), right: Math.max(12, window.innerWidth - rect.right) });
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !wrapper.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      trigger?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    // Capture before dialog/detail handlers so only the topmost sheet responds to Escape.
    document.addEventListener('keydown', onKeyDown, true);
    panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  if (actions.length === 0) return null;

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) wrapper.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' || open) return;
    event.preventDefault();
    setOpen(true);
  }

  return (
    <div ref={wrapper} className={cx(styles.more, className)} onKeyDown={onKeyDown}>
      <Button type="button" variant="outline" size={size} aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((value) => !value)}>
        {label}
      </Button>
      {open && typeof document !== 'undefined' && createPortal(
        <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) close(true); }}>
          <div
            ref={panel}
            id={panelId}
            data-dismiss-on-escape="true"
            role="group"
            aria-label={`${label} actions`}
            className={styles.panel}
            style={{ '--menu-top': `${position.top}px`, '--menu-right': `${position.right}px` } as CSSProperties}
          >
            {actions.map((action) => (
              <Button
                key={action.label}
                type="button"
                variant={action.danger ? 'danger-outline' : 'outline'}
                size={size}
                disabled={action.disabled}
                onClick={() => {
                  close(true);
                  void action.onSelect();
                }}
              >
                {action.label}
              </Button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
