// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { apiAssetUrl } from '../lib/api/client';

vi.mock('../shared/guide/isDemo', () => ({ isDemo: () => true, DEMO_IMAGE: 'data:image/svg+xml,demo' }));

describe('images in practice', () => {
  it('never reaches a server', () => {
    expect(apiAssetUrl('/field/care-forms/a/pdf')).toBe('data:image/svg+xml,demo');
  });
});
