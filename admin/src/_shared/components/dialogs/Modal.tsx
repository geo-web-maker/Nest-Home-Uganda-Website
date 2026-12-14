/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { Button } from '../ui/Button';
import styles from './Modal.module.css';

interface ModalProps {
  /** Unique id for the heading; the dialog is named by it. */
  id: string;
  title: ReactNode;
  /** Line under the title, for example what the dialog is about. */
  subtitle?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  /** Use a text close action only when a dialog has no separate cancel control. */
  closeVariant?: 'icon' | 'text';
  /** Hide the header button when the dialog's own footer already has a Cancel; Escape still closes. */
  hideClose?: boolean;
  className?: string;
  role?: 'dialog' | 'alertdialog';
  children: ReactNode;
}

/** The one admin dialog: backdrop, heading, Close button, Escape to close, focus moves inside. */
export function Modal({ id, title, subtitle, onClose, closeLabel = 'Close', closeVariant = 'icon', hideClose = false, className, role = 'dialog', children }: ModalProps) {
  const dialog = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    // Leave focus on a field that already took it (autoFocus); otherwise focus the dialog itself.
    if (!dialog.current?.contains(document.activeElement)) dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'));
      if (dialogs[dialogs.length - 1] === dialog.current) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className={styles.backdrop}>
      <section
        ref={dialog}
        tabIndex={-1}
        className={cx(styles.modal, className)}
        role={role}
        aria-modal="true"
        aria-labelledby={id}
      >
        <header className={styles.header}>
          <div>
            <h2 id={id}>{title}</h2>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
          {hideClose ? null : (
            closeVariant === 'text' ? (
              <Button variant="outline" onClick={onClose}>{closeLabel}</Button>
            ) : (
              <Button variant="outline" className={styles.closeIcon} aria-label={closeLabel} title={closeLabel} onClick={onClose}>
                <span aria-hidden="true">×</span>
              </Button>
            )
          )}
        </header>
        {children}
      </section>
    </div>
  );
}
