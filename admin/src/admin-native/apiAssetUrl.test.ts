import { describe, expect, it } from 'vitest';
import { apiAssetUrl } from './apiAssetUrl';

describe('apiAssetUrl', () => {
  it('puts the API address in front of an API path so Android loads it from the server', () => {
    expect(apiAssetUrl('/api/v1/public/media/abc', 'https://api.example.test')).toBe('https://api.example.test/api/v1/public/media/abc');
  });
  it('keeps the path as it is on the web, where the same origin forwards /api', () => {
    expect(apiAssetUrl('/api/v1/public/media/abc', '')).toBe('/api/v1/public/media/abc');
  });
  it('adds the API prefix to a short path', () => {
    expect(apiAssetUrl('/field/photos/1?x=2', 'https://api.example.test')).toBe('https://api.example.test/api/v1/field/photos/1?x=2');
  });
  it('leaves full addresses, blob and data URLs alone', () => {
    for (const url of ['https://cdn.example.test/a.jpg', 'blob:abc', 'data:image/png;base64,AAAA']) {
      expect(apiAssetUrl(url, 'https://api.example.test')).toBe(url);
    }
  });
});
