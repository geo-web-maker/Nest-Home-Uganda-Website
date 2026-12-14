/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import { useQuery } from '@tanstack/react-query';
import { apiClient, type ApiClient } from '../api/client';

export type SiteSettings = {
  business: {
    /** As shown to visitors, for example "0787 499 988". Turn into a tel: link with lib/phone.ts. */
    phone: string;
    /** Digits only, for wa.me links (lib/whatsapp.ts). */
    whatsapp: string;
    office: string;
    /** Opening hours; "Add opening hours" until supplied (spec 12.2). */
    hours?: string;
    location_strip?: string;
    name?: string;
    tagline?: string;
    facebook?: string;
    instagram?: string;
  };
  theme?: Record<string, string>;
  home?: { arches?: Array<{ title?: string; caption?: string }>; promise?: Array<{ title?: string; text?: string }>; show_sticky_bar?: boolean; headline?: string; accent?: string; lead?: string; btn1?: string; btn2?: string; hero_image_url?: string; location_strip?: string; show_team?: boolean; show_testimonials?: boolean };
  about?: { mission?: string; vision?: string; values?: Array<{ title?: string; text?: string }> };
  /** Admin overrides of built-in copy, keyed `<namespace>.<path>`, e.g. `site.about.title`. */
  text?: { overrides?: Record<string, string> };
  seo?: { home_title?: string; home_description?: string };
  site?: { hero_images?: Record<string, string> };
  forms?: { open_whatsapp_after?: boolean; who_options?: string[]; start_options?: string[]; consent_text?: string; thanks_message?: string };
};

export const DEFAULT_SITE: SiteSettings = {
  business: { phone: '0787 499 988', whatsapp: '256787499988', office: 'Kampala, Uganda' },
};

export const siteKey = ['site'] as const;

export function useSiteSettings(client: ApiClient = apiClient) {
  return useQuery({
    queryKey: siteKey,
    queryFn: () => client.get<SiteSettings>('/public/site', { params: { lang: 'en' } }),
    // Keep deterministic pre-render content but refresh from the API immediately on the client.
    initialData: DEFAULT_SITE,
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
  });
}
