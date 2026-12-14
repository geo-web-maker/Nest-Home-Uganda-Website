import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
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

const GAP = 8;
const EDGE = 8;

/** An overlay menu that never changes the height or width of the action row. */
export function MoreActions({ actions, label = 'More', size, className }: MoreActionsProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition>({ top: 0, right: 12 });
  const panelId = useId();
  const wrapper = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  const trigger = () => wrapper.current?.querySelector<HTMLButtonElement>('button[aria-expanded]') ?? null;
  const items = () => Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);

  // Place the panel from its measured height: below the button when it fits, above when it does not.
  // useLayoutEffect runs before paint, so the menu never flashes in the wrong place.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = trigger();
      if (!button) return;
      const rect = button.getBoundingClientRect();
      // The trigger scrolled out of view: the menu would point at nothing, so close it.
      if (rect.bottom < 0 || rect.top > window.innerHeight) { setOpen(false); return; }
      const height = panel.current?.offsetHeight ?? 0;
      const below = window.innerHeight - rect.bottom - GAP - EDGE;
      const above = rect.top - GAP - EDGE;
      const flip = height > below && above > below;
      const top = flip ? rect.top - GAP - height : rect.bottom + GAP;
      const next = {
        top: Math.max(EDGE, Math.min(top, window.innerHeight - height - EDGE)),
        right: Math.max(12, window.innerWidth - rect.right),
      };
      setPosition((current) => (current.top === next.top && current.right === next.right ? current : next));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !wrapper.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      trigger()?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    // Capture before dialog/detail handlers so only the topmost sheet responds to Escape.
    document.addEventListener('keydown', onKeyDown, true);
    // Focus moves into the menu for keyboard and screen reader users. The ring is drawn with :focus-visible,
    // so a mouse click opens the menu without a highlighted first row.
    items()[0]?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  if (actions.length === 0) return null;

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) trigger()?.focus();
  }

  function onWrapperKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' || open) return;
    event.preventDefault();
    setOpen(true);
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const enabled = items();
    if (event.key === 'Tab') {
      event.preventDefault();
      close(true);
      return;
    }
    if (enabled.length === 0) return;
    const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = (index + 1) % enabled.length;
    else if (event.key === 'ArrowUp') next = (index <= 0 ? enabled.length : index) - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = enabled.length - 1;
    if (next === null) return;
    event.preventDefault();
    enabled[next]?.focus();
  }

  return (
    <div ref={wrapper} className={cx(styles.more, className)} onKeyDown={onWrapperKeyDown}>
      <Button type="button" variant="outline" size={size} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen((value) => !value)}>
        {label}
      </Button>
      {open && typeof document !== 'undefined' && createPortal(
        <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) close(true); }}>
          <div
            ref={panel}
            id={panelId}
            data-dismiss-on-escape="true"
            role="menu"
            aria-label={`${label} actions`}
            className={styles.panel}
            style={{ '--menu-top': `${position.top}px`, '--menu-right': `${position.right}px` } as CSSProperties}
            onKeyDown={onMenuKeyDown}
          >
            {actions.map((action, index) => (
              <Fragment key={action.label}>
                {action.danger && index > 0 && !actions[index - 1]?.danger ? <div role="separator" className={styles.divider} /> : null}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  data-size={size}
                  className={cx(styles.item, action.danger && styles.danger)}
                  disabled={action.disabled}
                  onClick={() => {
                    close(true);
                    void action.onSelect();
                  }}
                >
                  {action.label}
                </button>
              </Fragment>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
