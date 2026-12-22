/**
 * Editorial content for the homepage that the backend does not hold (homepage redesign, 2026-12-14).
 * Words live in messages/<locale>/home.json; this file holds the facts that are not words: which photo shows what,
 * who took it, and which themes each area belongs to (used by the map filters).
 * Photos: temporary Wikimedia Commons files, see public/images/editorial/CREDITS.md.
 */

export type EditorialPhoto = {
  src: string;
  width: number;
  height: number;
  author: string;
  license: string;
};

export const EDITORIAL_PHOTOS = {
  hienLuong: { src: "/images/editorial/hien-luong-bridge.jpg", width: 2400, height: 1600, author: "Ryan Milani", license: "CC BY-SA 2.0" },
  benHai: { src: "/images/editorial/ben-hai-river.jpg", width: 1600, height: 1003, author: "Rolf Müller", license: "CC BY-SA 3.0" },
  citadel: { src: "/images/editorial/quang-tri-citadel.jpg", width: 2400, height: 1788, author: "Bùi Thụy Đào Nguyên", license: "CC BY-SA 4.0" },
  basketBoats: { src: "/images/editorial/cat-son-basket-boats.jpg", width: 2400, height: 1800, author: "Phương Huy", license: "Public domain" },
  laVang: { src: "/images/editorial/la-vang-bell-tower.jpg", width: 2288, height: 1520, author: "Hoangvantoanajc", license: "CC BY-SA 3.0" }
} as const satisfies Record<string, EditorialPhoto>;

export type EditorialPhotoKey = keyof typeof EDITORIAL_PHOTOS;

export function photoCredit(photo: EditorialPhoto) {
  return `${photo.author}, ${photo.license}, Wikimedia Commons`;
}

/** Themes for the map filters. Order is the order of the filter buttons. */
export const THEMES = ["history", "nature", "beach", "culture", "food"] as const;
export type Theme = (typeof THEMES)[number];

/**
 * What each area is known for, from well-established facts (owner to review):
 * Phong Nha – Kẻ Bàng caves (UNESCO), Võ Nguyên Giáp's resting place at Vũng Chùa, the Citadel in Đông Hà – Quảng Trị,
 * Hiền Lương and Vịnh Mốc near Cửa Tùng, the Vân Kiều and Pa Kô highlands of Khe Sanh – Đakrông, Cồn Cỏ island.
 */
export const AREA_THEMES: Record<string, readonly Theme[]> = {
  "phong-nha-ke-bang": ["nature", "culture"],
  "dong-hoi-nhat-le": ["beach", "food", "culture"],
  "vung-chua-dao-yen": ["beach", "history", "nature"],
  "dong-ha-thanh-co": ["history", "culture", "food"],
  "cua-tung-vinh-linh": ["beach", "history"],
  "cua-viet-gio-linh": ["beach", "food", "culture"],
  "khe-sanh-dakrong": ["nature", "history", "culture"],
  "dao-con-co": ["nature", "beach", "history"],
  "hai-lang": ["culture", "nature", "food"],
  "my-thuy": ["beach", "food"],
  "lao-bao": ["history", "culture"]
};

/** History chapters in time order; `areaPhoto` uses an area cover when no free photo of the site exists. */
export const CHRONICLE = [
  { key: "hienLuong", year: "1954", photo: "hienLuong" as EditorialPhotoKey, area: "cua-tung-vinh-linh" },
  { key: "vinhMoc", year: "1965", areaPhoto: "cua-tung-vinh-linh", area: "cua-tung-vinh-linh" },
  { key: "citadel", year: "1972", photo: "citadel" as EditorialPhotoKey, area: "dong-ha-thanh-co" }
] as const;

/** Dishes for the food passage (names and places are facts; the descriptions are in messages). */
export const DISHES = ["chaoBot", "botLoc", "hoTieu", "chaoCanh", "khoaiDeo"] as const;
