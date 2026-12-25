// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { adminDemoFetch } from './server';

describe('practice settings', () => {
  it('returns the list the Settings page reads', async () => {
    const response = await adminDemoFetch(`${window.location.origin}/api/v1/admin/settings`);
    const body = await response.json() as Array<{ key: string }>;
    expect(Array.isArray(body)).toBe(true);
    expect(body.map((entry) => entry.key)).toContain('business.name');
  });
});
