/**
 * Single source of truth for brand identity (spec 001 FR-001, FR-001a).
 * The brand name is a proper noun and is not translated; the slogan has a Vietnamese and an English version.
 */
export const brand = {
  name: "Về Quảng Trị",
  /** ASCII form for places that cannot carry diacritics (cookie names, service ids, file names). */
  slug: "vequangtri",
  slogan: {
    vi: "Đi để nhớ, về để thương",
    en: "Travel to remember, return to cherish"
  },
  description: {
    vi: "Khám phá điểm đến, quán ăn, nơi lưu trú và lên lịch trình cho chuyến đi Quảng Trị.",
    en: "Discover places, local food and stays, and plan your trip to Quảng Trị."
  },
  logo: "/images/brand/logo.svg",
  /** Public contact channels; fill in before launch. Empty values show "Đang cập nhật" in the footer. */
  contact: {
    email: "",
    phone: "",
    zalo: "",
    /** Where "Báo sai thông tin" points (a form URL); falls back to the email. */
    reportUrl: "",
    social: [] as ReadonlyArray<{ name: string; url: string }>
  }
} as const;

export type BrandLocale = keyof typeof brand.slogan;
