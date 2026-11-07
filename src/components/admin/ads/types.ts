// Types shared by the tabs of /admin/ads.
export type PlatformAd = {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  media_type: string;
  link_url: string | null;
  active: boolean;
  weight: number;
  priority: number;
  status: string;
  target_roles: string[];
  target_cities: string[];
  target_keywords: string[];
};

// ============ Packages Tab ============
export type Pkg = {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  impressions: number;
  price: number;
  currency: string;
  active: boolean;
  sort_order: number;
};

// ============ Playlists Tab ============
export type Playlist = {
  id: string;
  name: string;
  slug: string | null;
  clinic_id: string | null;
  transition: string;
  loop: boolean;
  active: boolean;
};
export type PlaylistItem = {
  id: string;
  ad_id: string;
  position: number;
  duration_seconds: number;
};
