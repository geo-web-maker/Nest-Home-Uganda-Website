import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, refreshAccessToken } from './client';
import { SESSION_EXPIRED_EVENT } from './sessionEvents';
import { WEB_CSRF_KEY } from './webCredential';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('../../platform/secureTokenStorage', () => ({ clearRefreshToken: vi.fn(), readRefreshToken: vi.fn(), saveRefreshToken: vi.fn() }));

const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

/** Routes by URL so the order of parallel calls does not matter. */
function server(handlers: Record<string, () => Response | Promise<Response>>) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = String(url).replace(/^.*\/api\/v1/, '');
    calls.push(path);
    const handler = handlers[path];
    if (!handler) throw new Error(`unexpected ${path}`);
    return handler();
  }));
  return calls;
}

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem(WEB_CSRF_KEY, 'csrf-1'); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('shared session refresh', () => {
  it('several parallel 401s spend the refresh token once and each request is retried with the new token', async () => {
    sessionStorage.setItem('nurse_access_token', 'old');
    let refreshes = 0;
    const seen: Record<string, string[]> = {};
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const path = String(url).replace(/^.*\/api\/v1/, '');
      if (path === '/auth/refresh') { refreshes += 1; await Promise.resolve(); return json(200, { access_token: 'new', csrf_token: 'csrf-2' }); }
      const auth = (init?.headers as Headers).get('Authorization') ?? '';
      (seen[path] ??= []).push(auth);
      return auth === 'Bearer new' ? json(200, { ok: path }) : json(401, { detail: 'expired' });
    }));
    const results = await Promise.all([apiRequest('/field/app/version'), apiRequest('/auth/app-access'), apiRequest('/field/me')]);
    expect(refreshes).toBe(1);
    expect(results).toEqual([{ ok: '/field/app/version' }, { ok: '/auth/app-access' }, { ok: '/field/me' }]);
    expect(seen['/field/me']).toEqual(['Bearer old', 'Bearer new']);
    expect(sessionStorage.getItem('nurse_access_token')).toBe('new');
  });

  it('a request sent before any token exists is renewed and retried (start-up race)', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const path = String(url).replace(/^.*\/api\/v1/, '');
      if (path === '/auth/refresh') return json(200, { access_token: 'fresh', csrf_token: 'csrf-2' });
      calls += 1;
      return (init?.headers as Headers).get('Authorization') === 'Bearer fresh' ? json(200, { ok: true }) : json(401);
    }));
    await expect(apiRequest('/field/me')).resolves.toEqual({ ok: true });
    expect(calls).toBe(2);
  });

  it('a refused refresh drops the dead token, raises the expiry signal and surfaces the 401', async () => {
    sessionStorage.setItem('nurse_access_token', 'old');
    const onExpired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    server({ '/field/me': () => json(401, { detail: 'expired' }), '/auth/refresh': () => json(401) });
    await expect(apiRequest('/field/me')).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem('nurse_access_token')).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  });

  it('a server failure during refresh keeps the session (no expiry signal)', async () => {
    sessionStorage.setItem('nurse_access_token', 'old');
    const onExpired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    server({ '/field/me': () => json(401), '/auth/refresh': () => json(503) });
    await expect(apiRequest('/field/me')).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem('nurse_access_token')).toBe('old');
    expect(onExpired).not.toHaveBeenCalled();
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  });

  it('never tries to refresh for the refresh or login calls themselves', async () => {
    const calls = server({ '/auth/login': () => json(401, { detail: 'bad password' }) });
    await expect(apiRequest('/auth/login', { method: 'POST', body: '{}' })).rejects.toMatchObject({ status: 401 });
    expect(calls).toEqual(['/auth/login']);
  });

  it('refreshAccessToken returns the same promise while one is running', async () => {
    sessionStorage.setItem('nurse_access_token', 'old');
    server({ '/auth/refresh': () => json(200, { access_token: 'n', csrf_token: 'c' }) });
    const a = refreshAccessToken(); const b = refreshAccessToken();
    expect(a).toBe(b);
    expect(await a).toBe('n');
  });
});

describe('retry while the server wakes up', () => {
  it('repeats a GET after 503 and then succeeds', async () => {
    vi.useFakeTimers();
    sessionStorage.setItem('nurse_access_token', 't');
    const replies = [json(503), json(502), json(200, { ok: true })];
    const fetchMock = vi.fn(async () => replies.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    const pending = apiRequest('/field/me');
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(pending).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('repeats a GET after a dropped connection', async () => {
    vi.useFakeTimers();
    const replies: Array<Response | Error> = [new TypeError('Failed to fetch'), json(200, { ok: 1 })];
    vi.stubGlobal('fetch', vi.fn(async () => { const n = replies.shift()!; if (n instanceof Error) throw n; return n; }));
    const pending = apiRequest('/field/app/version');
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(pending).resolves.toEqual({ ok: 1 });
  });

  it('never repeats a POST (it could be applied twice)', async () => {
    const fetchMock = vi.fn(async () => json(503, { detail: 'starting' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiRequest('/field/events', { method: 'POST', body: '{}' })).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after three retries and reports the error', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => json(503, { detail: 'starting' }));
    vi.stubGlobal('fetch', fetchMock);
    const pending = apiRequest('/field/me');
    const assertion = expect(pending).rejects.toMatchObject({ status: 503 });
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
