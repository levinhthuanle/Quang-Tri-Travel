import { cookies } from "next/headers";

/**
 * Server-side client for the FastAPI backend (spec 008 FR-004). Used by Server Components and generateMetadata.
 * Forwards the visitor's cookies (session + language), so the backend sees the same identity as the browser,
 * including the guest session minted by src/proxy.ts on the first request.
 */
const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

function withQuery(path: string, query?: Query) {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

export async function apiGet<T>(path: string, query?: Query): Promise<T> {
  const cookieHeader = (await cookies()).toString();
  const response = await fetch(`${BACKEND_URL}/api${withQuery(path, query)}`, {
    headers: { accept: "application/json", ...(cookieHeader ? { cookie: cookieHeader } : {}) },
    cache: "no-store"
  });
  const body = (await response.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error: { code: string; message: string } }
    | null;

  if (!response.ok || !body || body.ok !== true) {
    const error = body && body.ok === false ? body.error : { code: "INTERNAL", message: response.statusText };
    throw new ApiRequestError(response.status, error.code, error.message);
  }
  return body.data;
}

/** `null` instead of throwing for 404s, so pages can call notFound(). */
export async function apiGetOrNull<T>(path: string, query?: Query): Promise<T | null> {
  try {
    return await apiGet<T>(path, query);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}
