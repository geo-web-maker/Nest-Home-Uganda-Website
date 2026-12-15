import { ApiError } from '@shared/lib/api/client';
import type { AppAccess } from '../../../admin-native/appSwitch';
import { friendlyError } from '../../../admin-native/connection';

/** Delays between attempts when the server is slow, waking up or briefly failing. Tests set this to []. */
export const retryPolicy = { delays: [600, 1_500] as number[] };

const CACHE_PREFIX = 'nhc.admin.access.';
const CACHE_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export type AccessOutcome =
  | { kind: 'access'; access: AppAccess; source: 'live' | 'saved' }
  | { kind: 'scopes' } // the check could not be reached: use the account's own scopes (the server still enforces each call)
  | { kind: 'legacy' } // an older backend without the route
  | { kind: 'error'; message: string }; // the server answered and refused (401/403) or something unexpected

type Get = <T>(path: string) => Promise<T>;

function readSaved(userId: string): AppAccess | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + userId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; access?: AppAccess };
    if (!parsed.access || typeof parsed.at !== 'number' || Date.now() - parsed.at > CACHE_MAX_AGE_MS) return null;
    return parsed.access;
  } catch { return null; }
}

function save(userId: string, access: AppAccess): void {
  try { localStorage.setItem(CACHE_PREFIX + userId, JSON.stringify({ at: Date.now(), access })); } catch { /* storage may be unavailable */ }
}

/** Only these mean "the server could not answer", as opposed to "the server said no". */
export function isTransient(reason: unknown): boolean {
  if (!(reason instanceof ApiError)) return true; // anything thrown before a reply (network, timeout, parse)
  return reason.status === 0 || reason.status === 408 || reason.status === 429 || reason.status >= 500;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Asks the server which apps this account may use. A refusal is final. A failure to answer is retried, then the last
 * good answer for this account is used, then the account's own scopes. Locking someone out because the server was
 * asleep is worse than opening the shell: every admin endpoint enforces its scope on the server regardless.
 */
export async function loadAdminAccess(get: Get, userId: string, isCancelled: () => boolean = () => false): Promise<AccessOutcome> {
  let last: unknown;
  for (let attempt = 0; attempt <= retryPolicy.delays.length; attempt += 1) {
    try {
      const access = await get<AppAccess>('/auth/app-access');
      save(userId, access);
      return { kind: 'access', access, source: 'live' };
    } catch (reason) {
      last = reason;
      if (reason instanceof ApiError && reason.status === 404) return { kind: 'legacy' };
      if (!isTransient(reason)) break;
      if (attempt < retryPolicy.delays.length) {
        await sleep(retryPolicy.delays[attempt] ?? 0);
        if (isCancelled()) return { kind: 'scopes' };
      }
    }
  }
  if (isTransient(last)) {
    const saved = readSaved(userId);
    return saved ? { kind: 'access', access: saved, source: 'saved' } : { kind: 'scopes' };
  }
  return { kind: 'error', message: friendlyError(last, 'Admin app access could not be verified.') };
}
