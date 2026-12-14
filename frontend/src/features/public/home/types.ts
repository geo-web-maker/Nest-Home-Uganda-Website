// TODO(gen-types): replace with generated types
export type HomeSettings = {
  business?: { location_strip?: string };
  seo?: { home_title?: string; home_description?: string };
  home?: {
    show_team?: boolean;
    show_testimonials?: boolean;
    show_sticky_bar?: boolean;
    location_strip?: string;
    headline?: string;
    accent?: string;
    lead?: string;
    btn1?: string;
    btn2?: string;
    hero_image_url?: string;
  };
};
export type TestimonialPublic = { id: string; first_name: string; area: string; quote: string };
