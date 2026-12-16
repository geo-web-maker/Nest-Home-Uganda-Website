import { API_PREFIX } from '../../../lib/api/client';

export function teamPhotoUrl(mediaId: string | null): string | null {
  if (!mediaId) return null;
  return `${import.meta.env.VITE_API_URL ?? ''}${API_PREFIX}/public/media/${encodeURIComponent(mediaId)}`;
}
