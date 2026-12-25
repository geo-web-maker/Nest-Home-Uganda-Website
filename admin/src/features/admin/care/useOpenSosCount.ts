import { useEffect, useState } from 'react';
import { apiClient } from '@shared/lib/api/client';
import { isDemo } from '../../../shared/guide/isDemo';

/** Fired by the SOS screens after a case changes, so the nav badge updates at once. */
export const SOS_CHANGED_EVENT = 'nest:sos-changed';
const POLL_MS = 30_000;
type SosRow = { test?: boolean; status?: unknown } | null | undefined;
const CLOSED = ['resolved', 'closed', 'cancelled'];

export type SosPriorityStatus = 'disabled' | 'loading' | 'ready' | 'error';
export type SosPriorityState = { count: number; status: SosPriorityStatus };

/**
 * Reads the live safety queue. Unlike a cosmetic nav badge, consumers that gate another
 * experience can distinguish an empty queue from a failed/unfinished check.
 */
export function useOpenSosPriority(enabled: boolean, intervalMs = POLL_MS): SosPriorityState {
  const [state, setState] = useState<SosPriorityState>({ count: 0, status: enabled ? 'loading' : 'disabled' });
  useEffect(() => {
    if (!enabled || isDemo()) { setState({ count: 0, status: 'disabled' }); return; }
    let alive = true;
    let latestRequest = 0;
    setState((previous) => ({ count: previous.count, status: 'loading' }));
    const load = async () => {
      const requestId = ++latestRequest;
      try {
        const result = await apiClient.get<SosRow[] | { items?: SosRow[] }>('/admin/care/sos');
        const items: SosRow[] = Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];
        const open = items.filter((row) => !row?.test && !CLOSED.includes(String(row?.status ?? '').toLowerCase())).length;
        if (alive && requestId === latestRequest) setState({ count: open, status: 'ready' });
      } catch {
        // Preserve the last known count. A caller that needs a safety decision can fail closed.
        if (alive && requestId === latestRequest) setState((previous) => ({ count: previous.count, status: 'error' }));
      }
    };
    const tick = () => { if (document.visibilityState === 'visible') void load(); };
    void load();
    const timer = window.setInterval(tick, intervalMs);
    window.addEventListener(SOS_CHANGED_EVENT, tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(SOS_CHANGED_EVENT, tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [enabled, intervalMs]);
  return state;
}

/** Number of open, non-test SOS cases for navigation badges. */
export function useOpenSosCount(enabled: boolean, intervalMs = POLL_MS): number {
  const priority = useOpenSosPriority(enabled, intervalMs);
  return priority.status === 'ready' ? priority.count : 0;
}
