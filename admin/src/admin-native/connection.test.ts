import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@shared/lib/api/client';
import { API_TIMEOUT_MS, EDGE_TIMEOUT_MS, friendlyError, getConnection, getProbe, pingServer } from './connection';

beforeEach(() => { Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const ok = () => Promise.resolve(new Response('{}', { status: 200 }));

describe('pingServer', () => {
  it('is online when the edge and the backend both answer', async () => {
    vi.stubGlobal('fetch', vi.fn(ok));
    expect(await pingServer()).toBe('online');
    expect(getProbe().failure).toBeNull();
  });

  it('blames the network, not the server, when the edge cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    expect(await pingServer()).toBe('unreachable');
    expect(getProbe().failure).toBe('network');
    expect(friendlyError(new ApiError(0, 'network', 'x'))).toMatch(/this network is not reaching Bloomwell/i);
  });

  it('blames the server when the edge answers but the backend does not', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => (String(url).includes('/edge-ping') ? ok() : Promise.reject(new TypeError('x')))));
    expect(await pingServer()).toBe('unreachable');
    expect(getProbe().failure).toBe('server');
    expect(friendlyError(new ApiError(0, 'network', 'x'))).toBe("Connected, but the server isn't responding.");
  });

  it('allows a slow mobile network and a waking backend more than the old 4 seconds', () => {
    expect(EDGE_TIMEOUT_MS).toBeGreaterThanOrEqual(8_000);
    expect(API_TIMEOUT_MS).toBeGreaterThanOrEqual(20_000);
  });

  it('does not call the network at all when the device is offline', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const spy = vi.fn(ok); vi.stubGlobal('fetch', spy);
    expect(await pingServer()).toBe('offline');
    expect(spy).not.toHaveBeenCalled();
    expect(getConnection()).toBe('offline');
  });
});

describe('friendlyError never shows raw technical text', () => {
  it.each([
    ['a dropped connection', new TypeError('Failed to fetch')],
    ['a JSON parse error', new SyntaxError('Unexpected token < in JSON at position 0')],
    ['an HTML error page', new Error('<!DOCTYPE html><html>Bad gateway</html>')],
    ['an abort', Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })],
  ])('hides %s', (_label, error) => {
    const text = friendlyError(error, 'Could not load clients.');
    expect(text).not.toMatch(/fetch|token|json|doctype|html|abort/i);
  });

  it('uses the fallback for a 500 and keeps a real 4xx sentence', () => {
    expect(friendlyError(new ApiError(500, 'server_error', 'Traceback (most recent call last)'), 'Could not load clients.')).toBe('Could not load clients.');
    expect(friendlyError(new ApiError(403, 'forbidden', 'You do not have permission to do that.'))).toBe('You do not have permission to do that.');
  });

  it('treats 502/503/504 as the server not answering, and 429 as slow down', () => {
    expect(friendlyError(new ApiError(503, 'x', 'Service Unavailable'))).toMatch(/isn't responding|not reaching|offline/i);
    expect(friendlyError(new ApiError(429, 'rate', 'x'))).toMatch(/too many requests/i);
  });

  it('falls back for values that are not errors', () => {
    expect(friendlyError(undefined, 'Nope.')).toBe('Nope.');
    expect(friendlyError(undefined)).toBe('Something went wrong. Please try again.');
  });
});
