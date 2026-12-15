import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error The Worker is plain JavaScript with no type declarations.
import worker from '../../worker/index.js';

const env = { BACKEND_URL: 'https://api.example.test/nest', ASSETS: { fetch: vi.fn(async () => new Response('asset')) } };
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
const req = (path: string, init?: RequestInit) => new Request(`https://admin.example.test${path}`, init);

describe('admin Worker', () => {
  it('answers /api/edge-ping itself, without calling the backend', async () => {
    const fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy);
    const res = await worker.fetch(req('/api/edge-ping'), env);
    expect(res.status).toBe(200);
    expect((await res.json()).edge).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('retries a safe request that hit a sleeping backend, and gives each attempt a timeout', async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchSpy);
    const pending = worker.fetch(req('/api/v1/health'), env);
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
    vi.useRealTimers();
  });

  it('never retries a write', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('', { status: 503 }));
    vi.stubGlobal('fetch', fetchSpy);
    const res = await worker.fetch(req('/api/v1/admin/care/settings/x', { method: 'PUT', body: '{}' }), env);
    expect(res.status).toBe(503);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]![1].signal).toBeUndefined();
  });

  it('returns a readable error when the backend cannot be reached at all', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));
    const pending = worker.fetch(req('/api/v1/health'), env);
    await vi.runAllTimersAsync();
    const res = await pending;
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('upstream_unreachable');
    vi.useRealTimers();
  });

  it('keeps a free-tier backend awake with a scheduled health call', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response('ok')); vi.stubGlobal('fetch', fetchSpy);
    await worker.scheduled({}, env);
    expect(String(fetchSpy.mock.calls[0]![0])).toBe('https://api.example.test/nest/api/v1/health');
  });

  it('serves the app shell for everything that is not /api', async () => {
    const res = await worker.fetch(req('/care/readiness'), env);
    expect(await res.text()).toBe('asset');
  });
});
