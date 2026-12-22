import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "./safe-redirect";

describe("sanitizeNextPath", () => {
  it.each(["/", "/quan-an?q=bun#top", "/en/areas/phong-nha"])("allows internal path %s", (path) => {
    expect(sanitizeNextPath(path)).toBe(path);
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "evil.com",
    "",
    "/ok\nSet-Cookie:x"
  ])("rejects %j", (path) => {
    expect(sanitizeNextPath(path, "/fallback")).toBe("/fallback");
  });

  it("falls back for null and undefined", () => {
    expect(sanitizeNextPath(null)).toBe("/");
    expect(sanitizeNextPath(undefined, "/x")).toBe("/x");
  });
});
