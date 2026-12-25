/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createDemoFetch, type DemoRoute } from '../fakeServer';
import { DemoBlocked } from '../lockdown';

const routes: DemoRoute[] = [
  { method: 'POST', path: /^\/upload$/, handle: () => ({ accepted: true, practice: true }) },
];

describe('demo fake API', () => {
  it('returns a real JSON Response for a configured endpoint with multipart data', async () => {
    const fetcher = createDemoFetch(routes, vi.fn());
    const body = new FormData();
    body.set('label', 'Demo attachment');
    const response = await fetcher(new Request(`${window.location.origin}/api/v1/upload`, { method: 'POST', body }));
    expect(response).toBeInstanceOf(Response);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ accepted: true, practice: true });
  });

  it('rejects an unknown route rather than forwarding it', async () => {
    const record = vi.fn();
    const fetcher = createDemoFetch(routes, record);
    await expect(fetcher(`${window.location.origin}/api/v1/not-configured`)).rejects.toBeInstanceOf(DemoBlocked);
    expect(record).toHaveBeenCalledWith('GET /not-configured (unknown route)');
  });

  it('rejects network origins outside the configured fake API', async () => {
    const fetcher = createDemoFetch(routes, vi.fn());
    await expect(fetcher('https://example.com/api/v1/upload', { method: 'POST' })).rejects.toBeInstanceOf(DemoBlocked);
  });
});
