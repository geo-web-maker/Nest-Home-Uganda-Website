import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@shared/lib/api/client';
import { isTransient, loadAdminAccess, retryPolicy } from './appAccessCheck';

const entry = (allowed: boolean) => ({ allowed, url: null, android_package: '', apk_available: false });
const access = (adminAllowed: boolean) => ({ admin: entry(adminAllowed), nurse: entry(false), handoff_enabled: false });
const getWith = (...results: Array<unknown | Error>) => {
  const fn = vi.fn(async () => {
    const next = results.length > 1 ? results.shift() : results[0];
    if (next instanceof Error) throw next;
    return next;
  });
  return fn as unknown as <T>(path: string) => Promise<T> & typeof fn;
};

beforeEach(() => { localStorage.clear(); retryPolicy.delays = []; });

describe('loadAdminAccess', () => {
  it('returns the live answer and saves it for this account', async () => {
    const out = await loadAdminAccess(getWith(access(true)), 'u1');
    expect(out).toMatchObject({ kind: 'access', source: 'live' });
    expect(localStorage.getItem('nhc.admin.access.u1')).toContain('"allowed":true');
  });

  it('treats a refusal as final and does not retry', async () => {
    retryPolicy.delays = [1, 1];
    const get = getWith(new ApiError(403, 'forbidden', 'No'));
    const out = await loadAdminAccess(get, 'u1');
    expect(out).toEqual({ kind: 'error', message: 'No' });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('reports an older backend (404) as legacy', async () => {
    expect(await loadAdminAccess(getWith(new ApiError(404, 'nf', 'x')), 'u1')).toEqual({ kind: 'legacy' });
  });

  it('retries a failure to answer, then succeeds', async () => {
    retryPolicy.delays = [1, 1];
    const get = getWith(new ApiError(503, 'x', 'asleep'), new ApiError(0, 'network_error', 'offline'), access(true));
    const out = await loadAdminAccess(get, 'u1');
    expect(out).toMatchObject({ kind: 'access', source: 'live' });
    expect(get).toHaveBeenCalledTimes(3);
  });

  it('uses the last good answer when the server cannot be reached', async () => {
    await loadAdminAccess(getWith(access(true)), 'u1');
    const out = await loadAdminAccess(getWith(new ApiError(503, 'x', 'asleep')), 'u1');
    expect(out).toMatchObject({ kind: 'access', source: 'saved' });
  });

  it('falls back to the account scopes when nothing is saved', async () => {
    expect(await loadAdminAccess(getWith(new ApiError(0, 'network_error', 'offline')), 'u1')).toEqual({ kind: 'scopes' });
  });

  it('never uses another account\'s saved answer', async () => {
    await loadAdminAccess(getWith(access(true)), 'u1');
    expect(await loadAdminAccess(getWith(new ApiError(503, 'x', 'asleep')), 'u2')).toEqual({ kind: 'scopes' });
  });

  it('classifies errors', () => {
    expect(isTransient(new ApiError(0, 'n', 'x'))).toBe(true);
    expect(isTransient(new ApiError(429, 'n', 'x'))).toBe(true);
    expect(isTransient(new ApiError(500, 'n', 'x'))).toBe(true);
    expect(isTransient(new ApiError(401, 'n', 'x'))).toBe(false);
    expect(isTransient(new ApiError(403, 'n', 'x'))).toBe(false);
    expect(isTransient(new TypeError('failed'))).toBe(true);
  });
});
