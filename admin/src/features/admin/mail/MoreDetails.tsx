import { useId, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { ApiError } from '@shared/lib/api/client';
import { friendlyError } from '../../../admin-native/connection';
import styles from './MoreDetails.module.css';

/** The technical text behind a failure: message, status, endpoint and request id. Empty when there is nothing extra. */
export function technicalDetail(cause: unknown, summary: string): string {
  const lines: string[] = [];
  if (cause instanceof ApiError) {
    if (cause.message && cause.message !== summary) lines.push(cause.message);
    lines.push(`Status: ${cause.status}${cause.code ? ` (${cause.code})` : ''}`);
    if (cause.endpoint) lines.push(`Request: ${cause.endpoint}`);
    if (cause.requestId) lines.push(`Request ID: ${cause.requestId}`);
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
      <Button type="button" variant="outline" size="compact" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        {open ? 'Hide details' : 'More details'}
      </Button>
      {open ? <pre id={id} className={styles.detail}>{detail}</pre> : null}
    </div>
  );
}
