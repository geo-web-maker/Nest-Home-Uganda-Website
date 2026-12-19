import { isMediaUrl, mediaSrc, mediaSrcSet } from './media';

const ID = '0123456789abcdef01234567';

describe('media helpers', () => {
  it('recognises uploaded images, relative or absolute', () => {
    expect(isMediaUrl(`/api/v1/public/media/${ID}`)).toBe(true);
    expect(isMediaUrl(`https://bhcug.com/api/v1/public/media/${ID}?w=640`)).toBe(true);
    expect(isMediaUrl('/images/services/service-0-elderly.jpg')).toBe(false);
    expect(isMediaUrl('https://example.com/a.jpg')).toBe(false);
  });
  it('asks for one width and replaces an old width', () => {
    expect(mediaSrc(`/api/v1/public/media/${ID}`, 640)).toBe(`/api/v1/public/media/${ID}?w=640`);
    expect(mediaSrc(`/api/v1/public/media/${ID}?w=320`, 1024)).toBe(
      `/api/v1/public/media/${ID}?w=1024`,
    );
  });
  it('leaves other images alone', () => {
    expect(mediaSrc('/images/a.jpg', 640)).toBe('/images/a.jpg');
    expect(mediaSrcSet('/images/a.jpg')).toBeUndefined();
  });
  it('builds a srcset', () => {
    expect(mediaSrcSet(`/api/v1/public/media/${ID}`, [320, 640])).toBe(
      `/api/v1/public/media/${ID}?w=320 320w, /api/v1/public/media/${ID}?w=640 640w`,
    );
  });
});
