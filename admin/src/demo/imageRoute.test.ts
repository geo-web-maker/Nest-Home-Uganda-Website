// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { apiAssetUrl } from '../admin-native/apiAssetUrl';

vi.mock('../shared/guide/isDemo', () => ({ isDemo: () => true, DEMO_IMAGE: 'data:image/svg+xml,demo' }));

describe('images in practice', () => {
  it.each(['/api/v1/public/media/a', '/admin/care/photos/a', 'https://example.invalid/a.jpg'])('%s never reaches a server', (path) => {
    expect(apiAssetUrl(path)).toBe('data:image/svg+xml,demo');
  });

  it('keeps a local preview the user just picked', () => {
    expect(apiAssetUrl('blob:local')).toBe('blob:local');
  });
});
