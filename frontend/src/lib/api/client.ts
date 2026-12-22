/**
 * Client-side helpers for reading API responses. Works with both the standard envelope
 * (`error: { code, message }`) and the legacy one (`error: "message"`).
 */
export type ApiErrorInfo = { code: string | null; message: string };

export function readApiError(body: unknown, fallback: string): ApiErrorInfo {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error: unknown }).error;
    if (typeof error === "string" && error.trim()) return { code: null, message: error };
    if (error && typeof error === "object") {
      const { code, message } = error as { code?: unknown; message?: unknown };
      if (typeof message === "string" && message.trim()) {
        return { code: typeof code === "string" ? code : null, message };
      }
    }
  }
  return { code: null, message: fallback };
}

export function readApiErrorMessage(body: unknown, fallback: string) {
  return readApiError(body, fallback).message;
}
