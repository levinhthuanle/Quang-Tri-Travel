import { describe, expect, it } from "vitest";

/** Centres of the 8 seeded tourism areas (backend/app/seed/quang_tri.json). */
const seedAreas = [
  { slug: "phong-nha-ke-bang", latitude: 17.6077, longitude: 106.3003 },
  { slug: "dong-hoi-nhat-le", latitude: 17.475, longitude: 106.61 },
  { slug: "vung-chua-dao-yen", latitude: 17.89, longitude: 106.43 },
  { slug: "dong-ha-thanh-co", latitude: 16.79, longitude: 107.14 },
  { slug: "cua-tung-vinh-linh", latitude: 17.03, longitude: 107.1 },
  { slug: "cua-viet-gio-linh", latitude: 16.9, longitude: 107.15 },
  { slug: "khe-sanh-dakrong", latitude: 16.63, longitude: 106.75 },
  { slug: "dao-con-co", latitude: 17.1611, longitude: 107.3389 }
];
import { isInsideProvince, PROVINCE_OUTLINE, projectToTeaser, TEASER_ASPECT, TEASER_BOUNDS } from "./map-projection";

describe("home map projection", () => {
  it("maps the box corners to 0..1", () => {
    expect(projectToTeaser(TEASER_BOUNDS.maxLat, TEASER_BOUNDS.minLng)).toEqual({ x: 0, y: 0 });
    const corner = projectToTeaser(TEASER_BOUNDS.minLat, TEASER_BOUNDS.maxLng);
    expect(corner.x).toBeCloseTo(1, 6);
    expect(corner.y).toBeCloseTo(1, 6);
  });

  it("puts the north (Vũng Chùa) above the south (Khe Sanh) and the coast east of the mountains", () => {
    const vungChua = projectToTeaser(17.89, 106.43);
    const kheSanh = projectToTeaser(16.63, 106.75);
    const conCo = projectToTeaser(17.16, 107.34);
    expect(vungChua.y).toBeLessThan(kheSanh.y);
    expect(conCo.x).toBeGreaterThan(kheSanh.x);
  });

  it("clamps points outside the teaser box", () => {
    expect(projectToTeaser(21, 105)).toEqual({ x: 0, y: 0 });
  });

  it("is taller than wide, like the province", () => {
    expect(TEASER_ASPECT).toBeLessThan(1);
  });

  it("projects every seeded area inside the box", () => {
    for (const area of seedAreas) {
      expect(isInsideProvince(area.latitude, area.longitude)).toBe(true);
      const point = projectToTeaser(area.latitude, area.longitude);
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(1);
    }
  });

  it("keeps the outline inside the box", () => {
    for (const [lat, lng] of PROVINCE_OUTLINE) {
      expect(lat).toBeGreaterThan(TEASER_BOUNDS.minLat);
      expect(lng).toBeLessThan(TEASER_BOUNDS.maxLng);
    }
  });
});
