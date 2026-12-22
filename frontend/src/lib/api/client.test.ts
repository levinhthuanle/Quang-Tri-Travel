import { describe, expect, it } from "vitest";
import { readApiError, readApiErrorMessage } from "./client";

describe("readApiError", () => {
  it("reads the standard envelope", () => {
    expect(readApiError({ ok: false, error: { code: "EMAIL_TAKEN", message: "Taken" } }, "x")).toEqual({
      code: "EMAIL_TAKEN",
      message: "Taken"
    });
  });

  it("reads the legacy string shape", () => {
    expect(readApiError({ ok: false, error: "Legacy message" }, "x")).toEqual({ code: null, message: "Legacy message" });
  });

  it("falls back for missing, empty or malformed errors", () => {
    expect(readApiErrorMessage(null, "fallback")).toBe("fallback");
    expect(readApiErrorMessage({ ok: false }, "fallback")).toBe("fallback");
    expect(readApiErrorMessage({ error: "  " }, "fallback")).toBe("fallback");
    expect(readApiErrorMessage({ error: { code: "X" } }, "fallback")).toBe("fallback");
    expect(readApiErrorMessage("not json", "fallback")).toBe("fallback");
  });
});
