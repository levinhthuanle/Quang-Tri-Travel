/**
 * Message catalogs, one JSON file per namespace (vi = source of truth, en = optional translation).
 * Add a namespace: create messages/vi/<ns>.json + messages/en/<ns>.json and register it below.
 */
import vi_common from "./vi/common.json";
import vi_meta from "./vi/meta.json";
import vi_nav from "./vi/nav.json";
import vi_errors from "./vi/errors.json";
import vi_home from "./vi/home.json";
import vi_dashboard from "./vi/dashboard.json";
import vi_auth from "./vi/auth.json";
import vi_catalog from "./vi/catalog.json";
import vi_map from "./vi/map.json";
import vi_tours from "./vi/tours.json";
import vi_favorites from "./vi/favorites.json";
import vi_profile from "./vi/profile.json";
import vi_reviews from "./vi/reviews.json";
import vi_admin from "./vi/admin.json";
import vi_music from "./vi/music.json";
import vi_enums from "./vi/enums.json";
import vi_legal from "./vi/legal.json";
import en_common from "./en/common.json";
import en_meta from "./en/meta.json";
import en_nav from "./en/nav.json";
import en_errors from "./en/errors.json";
import en_home from "./en/home.json";
import en_dashboard from "./en/dashboard.json";
import en_auth from "./en/auth.json";
import en_catalog from "./en/catalog.json";
import en_map from "./en/map.json";
import en_tours from "./en/tours.json";
import en_favorites from "./en/favorites.json";
import en_profile from "./en/profile.json";
import en_reviews from "./en/reviews.json";
import en_admin from "./en/admin.json";
import en_music from "./en/music.json";
import en_enums from "./en/enums.json";
import en_legal from "./en/legal.json";

export const viMessages = {
  common: vi_common,
  meta: vi_meta,
  nav: vi_nav,
  errors: vi_errors,
  home: vi_home,
  dashboard: vi_dashboard,
  auth: vi_auth,
  catalog: vi_catalog,
  map: vi_map,
  tours: vi_tours,
  favorites: vi_favorites,
  profile: vi_profile,
  reviews: vi_reviews,
  admin: vi_admin,
  music: vi_music,
  enums: vi_enums,
  legal: vi_legal
};

export type Messages = typeof viMessages;

/** English catalog: may be incomplete; missing keys fall back to Vietnamese at runtime (spec 001 FR-007). */
export const enMessages: Record<keyof Messages, unknown> = {
  common: en_common,
  meta: en_meta,
  nav: en_nav,
  errors: en_errors,
  home: en_home,
  dashboard: en_dashboard,
  auth: en_auth,
  catalog: en_catalog,
  map: en_map,
  tours: en_tours,
  favorites: en_favorites,
  profile: en_profile,
  reviews: en_reviews,
  admin: en_admin,
  music: en_music,
  enums: en_enums,
  legal: en_legal
};

export const NAMESPACES = Object.keys(viMessages) as Array<keyof Messages>;
