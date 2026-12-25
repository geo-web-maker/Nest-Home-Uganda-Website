import { useSyncExternalStore } from 'react';
import { API_PREFIX, setNetworkObserver } from '@shared/lib/api/client';

/** offline = the device has no network; unreachable = it has one but the server does not answer. */
export type Connection = 'online' | 'offline' | 'unreachable';
let state: Connection = typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online';
const listeners = new Set<() => void>();
function set(next: Connection): void { if (next !== state) { state = next; listeners.forEach((l) => l()); } }
export const getConnection = (): Connection => state;
export const subscribeConnection = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useConnection = (): Connection => useSyncExternalStore(subscribeConnection, getConnection, getConnection);

/**
 * Why the last probe failed. `network` = this network never reached Bloomwell's edge (a carrier or
 * DNS problem). `server` = the edge answered but the backend did not (asleep, slow or down).
 */
export type ProbeFailure = 'network' | 'server' | null;
export type Probe = { failure: ProbeFailure; edgeMs: number | null; apiMs: number | null; at: number };
let lastProbe: Probe = { failure: null, edgeMs: null, apiMs: null, at: 0 };
export const getProbe = (): Probe => lastProbe;

// Mobile networks are slow and a sleeping backend takes up to a minute to wake, so these are generous.
export const EDGE_TIMEOUT_MS = 10_000;
export const API_TIMEOUT_MS = 25_000;

async function timed(url: string, ms: number): Promise<number | null> {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms); const started = Date.now();
  try { await fetch(url, { signal: ctl.signal, cache: 'no-store' }); return Date.now() - started; }
  catch { return null; }
  finally { clearTimeout(timer); }
}

/** Checks the edge first, then the backend. Updates the shared state and returns it. */
export async function pingServer(): Promise<Connection> {
  if (!navigator.onLine) { set('offline'); return state; }
  const base = import.meta.env.VITE_API_URL ?? '';
  const edgeMs = await timed(`${base}/api/edge-ping`, EDGE_TIMEOUT_MS);
  if (edgeMs === null) {
    lastProbe = { failure: 'network', edgeMs: null, apiMs: null, at: Date.now() };
    set(navigator.onLine ? 'unreachable' : 'offline');
    return state;
  }
  const apiMs = await timed(`${base}${API_PREFIX}/health`, API_TIMEOUT_MS);
  lastProbe = { failure: apiMs === null ? 'server' : null, edgeMs, apiMs, at: Date.now() };
  set(apiMs === null ? 'unreachable' : 'online');
  return state;
}

export function installConnectionMonitor(): void {
  setNetworkObserver((ok) => { if (ok) set('online'); else if (!navigator.onLine) set('offline'); else void pingServer(); });
  window.addEventListener('offline', () => set('offline'));
  window.addEventListener('online', () => void pingServer());
  window.setInterval(() => { if (state !== 'online') void pingServer(); }, 20_000);
  void pingServer();
}

/** The sentence for "the device has a network but the app is not getting answers". */
export function unreachableMessage(): string {
  return lastProbe.failure === 'network'
    ? 'Connected, but this network is not reaching Bloomwell. Try Wi-Fi or another mobile network.'
    : "Connected, but the server isn't responding.";
}

const TECHNICAL = /failed to fetch|networkerror|load failed|network request failed|unexpected token|unexpected end of json|is not valid json|<!doctype|<html|aborterror|the operation was aborted|signal is aborted|timed? ?out|traceback|internal server error|bad gateway|service unavailable|gateway time-?out|cannot read propert|undefined is not|is not a function|\bat \w+\s*\(/i;
export const GENERIC_ERROR = 'Something went wrong. Please try again.';

/** True when text reads like a code or transport message a person should never see. */
export function looksTechnical(message: string): boolean {
  const text = message.trim();
  return !text || text.length > 220 || /^[{[]/.test(text) || TECHNICAL.test(text);
}

/**
 * Plain-language text for a failed request. Real 4xx answers (a permission error, a validation
 * message) keep the server's own sentence. Server faults, dropped connections, timeouts and
 * parse errors never show raw text: they show the offline/unreachable wording or `fallback`.
 */
/** Names the fields a rejected save is waiting on, or null when the server did not name any. */
export function fieldProblems(error: unknown): string | null {
  const { status, fields } = (error ?? {}) as { status?: number; fields?: Record<string, string> };
  if (status !== 422 || !fields) return null;
  const lines = Object.entries(fields).map(([name, message]) => {
    const words = name.replace(/^body\./, '').replace(/\.en$/, '').replace(/[._]+/g, ' ').trim();
    const label = words.charAt(0).toUpperCase() + words.slice(1);
    const reason = /^field required$/i.test(message) ? 'this is required' : message.replace(/^Value error, /, '');
    return `${label}: ${reason}`;
  });
  return lines.length ? `Not saved yet. Please check: ${lines.join('; ')}` : null;
}

export function friendlyError(error: unknown, fallback: string = GENERIC_ERROR): string {
  const apiError = error && typeof error === 'object' && 'status' in error && typeof (error as { status?: unknown }).status === 'number' && 'message' in error && typeof (error as { message?: unknown }).message === 'string' ? error as { status: number; message: string } : null;
  const unreachable = (): string => (state === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine) ? "You're offline." : unreachableMessage());
  if (apiError) {
    const problems = fieldProblems(error);
    if (problems) return problems;
    if (apiError.status === 0 || apiError.status === 408 || apiError.status === 502 || apiError.status === 503 || apiError.status === 504) return unreachable();
    if (apiError.status >= 500) return fallback;
    if (apiError.status === 429) return 'Too many requests right now. Wait a moment and try again.';
    return looksTechnical(apiError.message) ? fallback : apiError.message;
  }
  if (error instanceof Error) {
    if (error instanceof TypeError || error.name === 'AbortError' || error.name === 'TimeoutError') return unreachable();
    return looksTechnical(error.message) ? fallback : error.message;
  }
  return fallback;
}
