import { useId, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { friendlyError } from '../../../admin-native/connection';
import styles from './MoreDetails.module.css';

/** The technical text behind a failure: message, status, endpoint and request id. Empty when there is nothing extra. */
export function technicalDetail(cause: unknown, summary: string): string {
  const lines: string[] = [];
  if (cause && typeof cause === 'object' && 'status' in cause && typeof cause.status === 'number') {
    const info = cause as { status: number; message?: unknown; code?: unknown; endpoint?: unknown; requestId?: unknown };
    if (typeof info.message === 'string' && info.message !== summary) lines.push(info.message);
    lines.push(`Status: ${info.status}${typeof info.code === 'string' && info.code ? ` (${info.code})` : ''}`);
    if (typeof info.endpoint === 'string') lines.push(`Request: ${info.endpoint}`);
    if (typeof info.requestId === 'string') lines.push(`Request ID: ${info.requestId}`);
  } else if (cause instanceof Error) {
    if (cause.message && cause.message !== summary) lines.push(`${cause.name}: ${cause.message}`);
  } else if (typeof cause === 'string' && cause && cause !== summary) {
    lines.push(cause);
  }
  return lines.join('\n');
}

/** A plain sentence for the person, and the technical text kept for the "More details" button. */
export function describeMailError(cause: unknown, fallback: string): { summary: string; detail: string } {
  const summary = friendlyError(cause, fallback);
  return { summary, detail: technicalDetail(cause, summary) };
}

export function MoreDetails({ detail }: { detail?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!detail) return null;
  return (
    <div className={styles.wrap}>
      <Button type="button" variant="outline" size="compact" className={styles.toggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        {open ? 'Hide details' : 'More details'}
      </Button>
      {open ? <pre id={id} className={styles.detail}>{detail}</pre> : null}
    </div>
  );
}
