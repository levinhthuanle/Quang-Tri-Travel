import { describe, expect, it } from "vitest";
import imageLoader from "./image-loader";

describe("imageLoader", () => {
  it("sends catalog photos to the backend resizer", () => {
    expect(imageLoader({ src: "/api/media/catalog/menus/a/01.jpg", width: 640, quality: 60 })).toBe(
      "/api/media/catalog/menus/a/01.jpg?w=640"
    );
  });

  it("sends admin uploads to the backend resizer", () => {
    expect(imageLoader({ src: "/api/media/uploads/places/abc/f00.webp", width: 384 })).toBe(
      "/api/media/uploads/places/abc/f00.webp?w=384"
    );
  });

  it("uses the built-in optimizer with an allowed quality", () => {
    expect(imageLoader({ src: "/images/areas/x/cover.jpg", width: 750, quality: 55 })).toBe(
      "/_next/image?url=%2Fimages%2Fareas%2Fx%2Fcover.jpg&w=750&q=60"
    );
    expect(imageLoader({ src: "/a.jpg", width: 16 })).toContain("&q=75");
    expect(imageLoader({ src: "/a.jpg", width: 16, quality: 30 })).toContain("&q=40");
  });
});
