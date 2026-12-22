import { describe, expect, it } from "vitest";
import { mergeMessages } from "./merge-messages";

describe("mergeMessages", () => {
  const vi = { nav: { home: "Trang chủ", map: "Bản đồ" }, common: { save: "Lưu" } };

  it("uses English where present and Vietnamese elsewhere", () => {
    expect(mergeMessages(vi, { nav: { home: "Home" } })).toEqual({
      nav: { home: "Home", map: "Bản đồ" },
      common: { save: "Lưu" }
    });
  });

  it("ignores empty strings and missing namespaces", () => {
    expect(mergeMessages(vi, { nav: { map: "  " } }).nav.map).toBe("Bản đồ");
    expect(mergeMessages(vi, {})).toEqual(vi);
    expect(mergeMessages(vi, null)).toEqual(vi);
  });

  it("never replaces a message group with a plain string", () => {
    expect(mergeMessages(vi, { nav: "oops" }).nav).toEqual(vi.nav);
  });

  it("does not mutate the base catalog", () => {
    mergeMessages(vi, { common: { save: "Save" } });
    expect(vi.common.save).toBe("Lưu");
  });
});
