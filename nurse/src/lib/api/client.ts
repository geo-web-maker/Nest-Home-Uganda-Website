import { Capacitor } from '@capacitor/core';
import { DEMO_IMAGE, isDemo } from '../../shared/guide/isDemo';
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from '../../platform/secureTokenStorage';
import { BUILD_HEADER, CLIENT_BUILD, markUpgradeRequired } from '../clientBuild';
import { SESSION_EXPIRED_EVENT } from './sessionEvents';
import { DEVICE_HEADER, deviceId } from './deviceId';
import { WEB_CSRF_KEY, clearStoredWebCredential, hasStoredWebCredential, saveWebCredential } from './webCredential';
export { WEB_CSRF_KEY, hasStoredWebCredential };
const apiBase = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

/** Resolve short-lived API asset paths against the configured API origin (including native builds). */
export function apiAssetUrl(path: string): string {
  if (isDemo()) return DEMO_IMAGE;
  const apiPath = path.startsWith('/api/v1/') ? path : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
  return `${apiBase}${apiPath}`;
}
export type ApiError = { status: number; detail: string; code?: string; requestId?: string; endpoint?: string };

const isLocalHostname = (host: string): boolean => host === '' || host === 'localhost' || host === '127.0.0.1';

/**
 * A web build without VITE_API_URL calls its own origin and relies on the Worker (worker/index.js, see
 * docs/CLOUDFLARE_API_PROXY.md) to forward /api/* to the backend. When that Worker is missing, the static host
 * answers instead: 405 or 404 for a request with a body, or the app page itself for a GET. Real API answers are always JSON.
 */
export function isStaticHostAnswer(status: number, contentType: string | null, bodyWasJson: boolean): boolean {
  if (status >= 200 && status < 300) return (contentType ?? '').toLowerCase().includes('text/html');
  return (status === 405 || status === 404) && !bodyWasJson;
}

function apiNotForwarded(method: string, path: string): ApiError {
  return {
    status: 0,
    code: 'api_not_forwarded',
    endpoint: `${method} /api/v1${path}`,
    detail: 'The app reached its own website instead of the API. Requests to /api are not being forwarded to the backend. Deploy the Worker with BACKEND_URL set (docs/CLOUDFLARE_API_PROXY.md), or rebuild the app with VITE_API_URL set to the backend.',
  };
}

/** Browser (PWA): exchange the HttpOnly refresh cookie for a new access token, using the stored CSRF twin. */
export async function restoreWebSession(): Promise<string | null> {
  const csrf = localStorage.getItem(WEB_CSRF_KEY);
  if (!csrf) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, [DEVICE_HEADER]: deviceId() },
      credentials: apiBase ? 'include' : 'same-origin',
      signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
  if (response.status === 401 || response.status === 403) { clearStoredWebCredential(); return null; }
  if (!response.ok) throw new Error(`Session restore failed (${response.status})`);
  const refreshed = await response.json() as { access_token?: string; csrf_token?: string };
  if (!refreshed.access_token) throw new Error('Session restore returned an incomplete token response.');
  if (refreshed.csrf_token) { saveWebCredential(refreshed.csrf_token); sessionStorage.setItem('nurse_csrf_token', refreshed.csrf_token); }
  sessionStorage.setItem('nurse_access_token', refreshed.access_token);
  return refreshed.access_token;
}
export async function restoreNativeSession(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return restoreWebSession();
  const refreshToken = await readRefreshToken();
  if (!refreshToken) return null;
  // A dead or captive network must not hang the restore forever: callers treat a thrown error as "offline, try later".
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/v1/auth/native/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': 'native', [DEVICE_HEADER]: deviceId() },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
  if (response.status === 401 || response.status === 403) {
    await clearRefreshToken();
    return null;
  }
  if (!response.ok) throw new Error(`Session restore failed (${response.status})`);
  const refreshed = await response.json() as { access_token: string; refresh_token: string };
  if (!refreshed.access_token || !refreshed.refresh_token) throw new Error('Session restore returned an incomplete token response.');
  sessionStorage.setItem('nurse_access_token', refreshed.access_token);
  await saveRefreshToken(refreshed.refresh_token);
  return refreshed.access_token;
}
/** Paths that must never trigger a refresh-and-retry (they are part of signing in or refreshing). */
const NO_REFRESH_PATHS = ['/auth/refresh', '/auth/native/', '/auth/login', '/auth/handoff/redeem', '/auth/set-password', '/auth/accept-invite'];
export { SESSION_EXPIRED_EVENT };
let refreshInFlight: Promise<string | null> | null = null;

/**
 * One session refresh at a time, for web and native. The server rotates the refresh token on every use, so
 * several requests that all hit a 401 together (start-up fires version, app-access and profile at once) must
 * share a single refresh instead of each spending the same token.
 * Resolves the new access token, or null when the session is gone or could not be renewed right now.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const hadToken = Boolean(sessionStorage.getItem('nurse_access_token'));
  refreshInFlight = (async () => {
    try {
      const token = await restoreNativeSession();
      if (!token && hadToken) {
        // A refusal (not a network fault): drop the dead token so timers stop calling the API with it.
        sessionStorage.removeItem('nurse_access_token');
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      }
      return token;
    } catch {
      return null; // offline or server unavailable: keep the session and let the caller report the failure
    }
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

const RETRY_STATUS = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [700, 1_800, 3_500];
/** A stalled mobile connection must fail in a known time instead of hanging. */
const REQUEST_TIMEOUT_MS = 45_000;
const UPLOAD_TIMEOUT_MS = 180_000;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A sleeping or restarting backend answers 502/503/504 or drops the connection. Only safe (GET) calls are repeated. */
async function fetchWithRetry(url: string, init: RequestInit, safe: boolean): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const last = !safe || attempt >= RETRY_DELAYS_MS.length;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), typeof FormData !== 'undefined' && init.body instanceof FormData ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
      const callerAbort = () => controller.abort();
      init.signal?.addEventListener('abort', callerAbort, { once: true });
      let response: Response;
      try { response = await fetch(url, { ...init, signal: controller.signal }); }
      finally { clearTimeout(timer); init.signal?.removeEventListener('abort', callerAbort); }
      if (last || !RETRY_STATUS.has(response.status)) return response;
    } catch (error) {
      if (last || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw error;
    }
    await sleep(RETRY_DELAYS_MS[attempt]);
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem('nurse_access_token');
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (token) headers.set(BUILD_HEADER, String(CLIENT_BUILD));
  if (Capacitor.isNativePlatform() && (path.startsWith('/auth/native/') || path === '/auth/handoff/redeem')) headers.set('X-Client','native');
  if (path === '/auth/login' || path === '/auth/devices' || path.startsWith('/auth/native/')) headers.set(DEVICE_HEADER, deviceId());
  // Only a web build without VITE_API_URL on a real host depends on the Worker. Local development and native builds do not.
  const sameOriginOnRealHost = !apiBase && !Capacitor.isNativePlatform() && !isLocalHostname(typeof location !== 'undefined' ? location.hostname : '');
  let response: Response;
  try {
    response = await fetchWithRetry(`${apiBase}/api/v1${path}`, { ...init, headers, credentials: apiBase ? 'include' : 'same-origin' }, (init.method ?? 'GET').toUpperCase() === 'GET');
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw { status: 0, code: 'network_error', endpoint: `${init.method ?? 'GET'} /api/v1${path}`, detail: `Could not reach the API endpoint. No HTTP response was received. Check the API URL, internet connection, DNS/TLS and CORS configuration. Browser detail: ${reason}.` } satisfies ApiError;
  }
  if (response.status === 401 && !NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix))) {
    // Web and native alike: renew once (shared with every other request that failed the same way), then retry once.
    // If another request already renewed the session while this one was in flight, just use that token.
    const current = sessionStorage.getItem('nurse_access_token');
    const renewed = current && current !== token ? current : await refreshAccessToken();
    if (renewed) {
      headers.set('Authorization', `Bearer ${renewed}`);
      headers.set(BUILD_HEADER, String(CLIENT_BUILD));
      try {
        response = await fetchWithRetry(`${apiBase}/api/v1${path}`, { ...init, headers, credentials: apiBase ? 'include' : 'same-origin' }, (init.method ?? 'GET').toUpperCase() === 'GET');
      } catch (cause) {
        const reason = cause instanceof Error ? cause.message : String(cause);
        throw { status: 0, code: 'network_error', endpoint: `${init.method ?? 'GET'} /api/v1${path}`, detail: `Could not reach the API endpoint after renewing the session. Browser detail: ${reason}.` } satisfies ApiError;
      }
    }
  }
  if (response.status === 426) markUpgradeRequired(); // this app is older than the server allows
  if (!response.ok) {
    let detail = `The API returned HTTP ${response.status} for ${init.method ?? 'GET'} ${path}.`;
    let code: string | undefined;
    let requestId = response.headers.get('X-Request-ID') ?? undefined;
    let bodyWasJson = false;
    try {
      const body = await response.json() as { error?: { code?: string; message?: string; request_id?: string }; detail?: string; message?: string };
      detail = body.error?.message ?? body.detail ?? body.message ?? detail;
      code = body.error?.code;
      requestId = body.error?.request_id ?? requestId;
      bodyWasJson = true;
    } catch { /* proxy may return plain text or HTML */ }
    if (sameOriginOnRealHost && isStaticHostAnswer(response.status, response.headers.get('content-type'), bodyWasJson)) throw apiNotForwarded(init.method ?? 'GET', path);
    throw { status: response.status, detail, code, requestId, endpoint: `${init.method ?? 'GET'} /api/v1${path}` } satisfies ApiError;
  }
  if (sameOriginOnRealHost && isStaticHostAnswer(response.status, response.headers.get('content-type'), true)) throw apiNotForwarded(init.method ?? 'GET', path);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
