import type { ServicePublic } from '../../../types';

// Uploaded service thumbnails are served by the public media endpoint. Keep the local
// fallback for records that predate the media library.
const PHOTOS: Record<number, string> = {
  1: '/images/services/service-0-elderly.jpg',
  2: '/images/services/service-1-postnatal.jpg',
  3: '/images/services/service-2-wound-care.jpg',
  6: '/images/services/service-5-chronic.jpg',
};

export function servicePhotoUrl(service: ServicePublic): string | null {
  if (service.photo_media_id) return `/api/v1/public/media/${encodeURIComponent(service.photo_media_id)}`;
  return service.hero_image_url || PHOTOS[service.number] || null;
}
