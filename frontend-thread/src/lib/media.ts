/**
 * Uploaded images are served by the API at /api/v1/public/media/<id>. Add `?w=<pixels>` and the
 * server sends the smallest WebP copy that is at least that wide, so a thumbnail does not download
 * the full photo. Other image URLs (files in /public, outside links) are left as they are.
 */
const MEDIA_URL = /^((?:https?:\/\/[^/]+)?\/api\/v1\/public\/media\/[0-9a-f]{24})(?:\?.*)?$/;

/** Widths the backend makes (backend/app/modules/media/optimize.py VARIANT_WIDTHS). */
export const MEDIA_WIDTHS = [320, 640, 1024, 1600] as const;

export function isMediaUrl(url: string): boolean {
  return MEDIA_URL.test(url);
}

/** The URL for one width. Returns the input unchanged when it is not an uploaded image. */
export function mediaSrc(url: string, width: number): string {
  const match = MEDIA_URL.exec(url);
  return match ? `${match[1]}?w=${width}` : url;
}

/**
 * `srcset` for an uploaded image, or undefined for anything else. Pair it with an accurate `sizes`
 * value: the browser picks the smallest copy that fills the slot at the screen's pixel density.
 */
export function mediaSrcSet(
  url: string,
  widths: readonly number[] = MEDIA_WIDTHS,
): string | undefined {
  if (!isMediaUrl(url)) return undefined;
  return widths.map((width) => `${mediaSrc(url, width)} ${width}w`).join(', ');
}
