import type { NextRequest } from "next/server";

/**
 * Streams the trip assistant's answer (POST /api/assistant/chat, text/event-stream) from FastAPI to the browser.
 *
 * Every other /api/* call goes through the rewrite in next.config.ts, but that path gzips the proxied response and
 * holds the whole SSE stream until it ends (checked with a browser-like `Accept-Encoding`). This route handler wins
 * over the rewrite (filesystem routes come first) and pipes the body through untouched, with `no-transform` so no
 * compression layer buffers it. Cookies are forwarded so the backend sees the same guest session / account.
 */
const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const cookie = request.headers.get("cookie");
  const acceptLanguage = request.headers.get("accept-language");
  let upstream: Response;
  try {
    upstream = await fetch(`${BACKEND_URL}/api/assistant/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        ...(cookie ? { cookie } : {}),
        ...(acceptLanguage ? { "accept-language": acceptLanguage } : {})
      },
      body: await request.text(),
      cache: "no-store",
      // Stop asking the model when the visitor presses Stop or leaves the page.
      signal: request.signal
    });
  } catch {
    return Response.json(
      { ok: false, error: { code: "PROVIDER_ERROR", message: "Assistant backend unreachable" } },
      { status: 502 }
    );
  }

  const headers = new Headers({
    "content-type": upstream.headers.get("content-type") ?? "application/json",
    "cache-control": "no-cache, no-transform",
    "x-accel-buffering": "no"
  });
  for (const value of upstream.headers.getSetCookie()) headers.append("set-cookie", value);
  return new Response(upstream.body, { status: upstream.status, headers });
}
