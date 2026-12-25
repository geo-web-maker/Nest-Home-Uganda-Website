import { DEMO_IMAGE, isDemo } from '../shared/guide/isDemo';
const apiBase = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

/**
 * Turns an API-relative image or file path (`/api/v1/...`) into an address the page can load.
 * On the web the same origin forwards /api to the backend. In the Android app the page itself is served from the phone,
 * so a bare `/api/v1/...` points at the app's own files and the image never appears. Full addresses and blob or data
 * URLs are returned unchanged.
 */
export function apiAssetUrl(path: string, base: string = apiBase): string {
  if (!path) return path;
  if (isDemo() && !/^(data:|blob:)/i.test(path)) return DEMO_IMAGE;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const apiPath = path.startsWith('/api/v1/') ? path : `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
  return `${base}${apiPath}`;
}
