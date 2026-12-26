import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** A care form as its own full page. The tabs and SOS button stay on top of it. */
export function FormPage({ labelledBy, className = '', children }: { labelledBy: string; className?: string; children: ReactNode }) {
  useEffect(() => {
    // Keep keyboard and screen readers out of the covered page.
    const covered = document.querySelector('main.app-shell');
    covered?.setAttribute('inert', '');
    return () => covered?.removeAttribute('inert');
  }, []);
  return createPortal(
    <section className={`cf-page${className ? ` ${className}` : ''}`} role="dialog" aria-modal="false" aria-labelledby={labelledBy}>
      <div className="cf-page__body">{children}</div>
    </section>,
    document.body,
  );
}
