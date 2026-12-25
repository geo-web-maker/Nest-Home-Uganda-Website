import { useId, useState } from 'react';
import { PillButton } from '../../ui/PillButton';

/** The technical text behind a failure (message, status, endpoint, request id), or '' when there is nothing extra. */
export function technicalDetail(cause: unknown): string {
  const lines: string[] = [];
  if (cause && typeof cause === 'object') {
    const info = cause as { name?: unknown; message?: unknown; detail?: unknown; status?: unknown; code?: unknown; endpoint?: unknown; requestId?: unknown };
    const text = typeof info.detail === 'string' ? info.detail : cause instanceof Error ? `${cause.name}: ${cause.message}` : '';
    if (text) lines.push(text);
    if (typeof info.status === 'number') lines.push(`Status: ${info.status}${typeof info.code === 'string' && info.code ? ` (${info.code})` : ''}`);
    if (typeof info.endpoint === 'string') lines.push(`Request: ${info.endpoint}`);
    if (typeof info.requestId === 'string') lines.push(`Request ID: ${info.requestId}`);
  } else if (typeof cause === 'string' && cause) {
    lines.push(cause);
  }
  const joined = lines.join('\n');
  return joined.length > 900 ? `${joined.slice(0, 897)}…` : joined;
}

export function MoreDetails({ detail }: { detail?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!detail) return null;
  return (
    <div className="mail-more">
      <PillButton type="button" tone="ghost" size="sm" showArrow={false} className="mail-more__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        {open ? 'Hide details' : 'More details'}
      </PillButton>
      {open ? <pre id={id} className="mail-more__detail">{detail}</pre> : null}
    </div>
  );
}
