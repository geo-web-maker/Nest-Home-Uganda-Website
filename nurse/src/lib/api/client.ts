import { Capacitor } from '@capacitor/core';
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from '../../platform/secureTokenStorage';
import { BUILD_HEADER, CLIENT_BUILD, markUpgradeRequired } from '../clientBuild';
import { WEB_CSRF_KEY, clearStoredWebCredential, hasStoredWebCredential, saveWebCredential } from './webCredential';
export { WEB_CSRF_KEY, hasStoredWebCredential };
const apiBase = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

/** Resolve short-lived API asset paths against the configured API origin (including native builds). */
export function apiAssetUrl(path: string): string {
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
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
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
      headers: { 'Content-Type': 'application/json', 'X-Client': 'native' },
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
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = sessionStorage.getItem('nurse_access_token');
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (token) headers.set(BUILD_HEADER, String(CLIENT_BUILD));
  if (Capacitor.isNativePlatform() && (path.startsWith('/auth/native/') || path === '/auth/handoff/redeem')) headers.set('X-Client','native');
  // Only a web build without VITE_API_URL on a real host depends on the Worker. Local development and native builds do not.
  const sameOriginOnRealHost = !apiBase && !Capacitor.isNativePlatform() && !isLocalHostname(typeof location !== 'undefined' ? location.hostname : '');
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/v1${path}`, { ...init, headers, credentials: apiBase ? 'include' : 'same-origin' });
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw { status: 0, code: 'network_error', endpoint: `${init.method ?? 'GET'} /api/v1${path}`, detail: `Could not reach the API endpoint. No HTTP response was received. Check the API URL, internet connection, DNS/TLS and CORS configuration. Browser detail: ${reason}.` } satisfies ApiError;
  }
  if (response.status === 401 && Capacitor.isNativePlatform() && !path.startsWith('/auth/native/')) {
    const refreshToken=await readRefreshToken();
    if (refreshToken) {
      try {
        const refreshResponse=await fetch(`${apiBase}/api/v1/auth/native/refresh`,{method:'POST',headers:{'Content-Type':'application/json','X-Client':'native'},body:JSON.stringify({refresh_token:refreshToken})});
        if (refreshResponse.ok) { const refreshed=await refreshResponse.json() as {access_token:string;refresh_token:string}; sessionStorage.setItem('nurse_access_token',refreshed.access_token); await saveRefreshToken(refreshed.refresh_token); headers.set('Authorization',`Bearer ${refreshed.access_token}`); response=await fetch(`${apiBase}/api/v1${path}`,{...init,headers}); }
        else { await clearRefreshToken(); sessionStorage.removeItem('nurse_access_token'); }
      } catch { /* The outbox remains local until the network returns. */ }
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
