/**
 * Homepage "Một ngày ở Quảng Trị" (2026-12-23): the facts that are not words.
 * Words live in messages/<locale>/home.json. Place slugs are real records (GET /api/places); scope is former
 * Quảng Trị only (owner decision, 2026-12-22).
 */

/**
 * The route of the dawn chapter, in travel order: from Cồn Cỏ island to the coast of Vĩnh Linh, down across the
 * 17th parallel to Đông Hà and the Citadel, then west along Highway 9 to Khe Sanh and Cu Vơ peak.
 */
export const DAWN_ROUTE = [
  "dao-con-co",
  "mui-treo",
  "dia-dao-vinh-moc",
  "cau-hien-luong",
  "nghia-trang-liet-si-duong-9",
  "thanh-co-quang-tri",
  "thanh-dia-la-vang",
  "san-bay-ta-con",
  "dinh-cu-vo"
] as const;

/** The map frame of the route: former Quảng Trị (the outline continues north, off frame). */
export const ROUTE_BOUNDS = { minLat: 16.5, maxLat: 17.28, minLng: 106.45, maxLng: 107.45 } as const;

/**
 * Dishes of the noon chapter. Each links to the places to eat of the area it comes from (facts, owner to review):
 * bánh bột lọc (Mỹ Chánh, Hải Lăng; best known in Đông Hà and Quảng Trị town), bánh ướt thịt heo (Đông Hà),
 * cháo bột (Hải Lăng, also everywhere at breakfast), hải sản Cửa Tùng – Cửa Việt, cà phê Khe Sanh (Arabica on red
 * basalt soil).
 */
export const DISHES = [
  { key: "botLoc", area: "dong-ha-thanh-co", q: "bánh lọc" },
  { key: "banhUot", area: "dong-ha-thanh-co" },
  { key: "chaoBot", area: "cua-tung-vinh-linh" },
  { key: "haiSan", area: "cua-tung-vinh-linh" },
  { key: "caPhe", area: "khe-sanh-dakrong" }
] as const;

export type DishKey = (typeof DISHES)[number]["key"];

/** Sample trips. Day n of a longer trip is day n of the list, so "2 ngày" = day 1 + day 2. */
export const TRIP_DAYS = [
  {
    key: "day1",
    area: "cua-tung-vinh-linh",
    stops: [
      { time: "07:00", place: "dia-dao-vinh-moc" },
      { time: "10:00", place: "cau-hien-luong" },
      { time: "11:30", meal: true },
      { time: "16:30", place: "bien-cua-tung" }
    ]
  },
  {
    key: "day2",
    area: "dong-ha-thanh-co",
    stops: [
      { time: "07:30", place: "thanh-co-quang-tri" },
      { time: "11:30", meal: true },
      { time: "14:00", place: "thanh-dia-la-vang" },
      { time: "16:30", place: "tram-tra-loc" }
    ]
  },
  {
    key: "day3",
    area: "khe-sanh-dakrong",
    stops: [
      { time: "07:30", place: "nghia-trang-liet-si-duong-9" },
      { time: "11:30", meal: true },
      { time: "14:00", place: "san-bay-ta-con" },
      { time: "17:00", place: "dinh-cu-vo" }
    ]
  }
] as const;
