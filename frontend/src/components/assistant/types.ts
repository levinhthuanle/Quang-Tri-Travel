/**
 * Contract of the trip assistant API (specs/007-ai-trip-assistant, backend/app/modules/assistant):
 * POST /api/assistant/chat streams these SSE events; GET /api/assistant/conversations/{id} returns the same shapes.
 */
import type { SseMessage } from "./sse";

export type AssistantTool = "search_catalog" | "get_place" | "list_areas" | "plan_trip";
export const ASSISTANT_ERROR_CODES = ["RATE_LIMITED", "ASSISTANT_DISABLED", "PROVIDER_ERROR", "BAD_REQUEST"] as const;
/** NETWORK is ours: the request or the stream broke before the backend could answer. */
export type AssistantErrorCode = (typeof ASSISTANT_ERROR_CODES)[number] | "NETWORK";

export type AssistantImage = { url: string; alt: string };

export type AssistantSource = {
  kind: "place" | "restaurant" | "stay";
  slug: string;
  title: string;
  areaName: string | null;
  href: string | null;
  mapsUrl: string | null;
  image: AssistantImage | null;
};

export type MealType = "BREAKFAST" | "LUNCH" | "SNACK" | "DINNER" | "COFFEE" | "NIGHT";

export type ItineraryStop = {
  kind: "restaurant" | "place";
  slug: string;
  name: string;
  href: string | null;
  arrivalAt: string;
  durationMinutes: number;
  mealType: MealType | null;
  cost: number | null;
  isCostKnown: boolean;
  image: AssistantImage | null;
};

export type ItineraryDay = { day: number; date: string | null; stops: ItineraryStop[] };

export type AssistantItinerary = {
  draftId: string;
  title: string;
  areaName: string | null;
  numberOfDays: number;
  summary: { totalDistanceKm: number; totalCost: number | null; unknownCostStops: number };
  days: ItineraryDay[];
  warnings: string[];
  warningCodes: string[];
};

export type AssistantEvent =
  | { type: "conversation"; conversationId: string }
  | { type: "status"; tool: AssistantTool | string }
  | { type: "text"; delta: string }
  | { type: "sources"; items: AssistantSource[] }
  | { type: "itinerary"; itinerary: AssistantItinerary }
  | { type: "done" }
  | { type: "error"; code: AssistantErrorCode };

export type StoredMessage = {
  role: "user" | "assistant";
  text: string;
  sources?: AssistantSource[] | null;
  itinerary?: AssistantItinerary | null;
};

export function toErrorCode(code: unknown): AssistantErrorCode {
  return (ASSISTANT_ERROR_CODES as readonly unknown[]).includes(code) ? (code as AssistantErrorCode) : "PROVIDER_ERROR";
}

/** One SSE message -> a typed event; null for unknown events or broken JSON (ignored rather than fatal). */
export function decodeAssistantEvent({ event, data }: SseMessage): AssistantEvent | null {
  let payload: Record<string, unknown>;
  try {
    const parsed: unknown = data ? JSON.parse(data) : {};
    if (!parsed || typeof parsed !== "object") return null;
    payload = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (event) {
    case "conversation":
      return typeof payload.conversationId === "string"
        ? { type: "conversation", conversationId: payload.conversationId }
        : null;
    case "status":
      return typeof payload.tool === "string" ? { type: "status", tool: payload.tool } : null;
    case "text":
      return typeof payload.delta === "string" ? { type: "text", delta: payload.delta } : null;
    case "sources":
      return Array.isArray(payload.items) ? { type: "sources", items: payload.items as AssistantSource[] } : null;
    case "itinerary":
      return Array.isArray(payload.days)
        ? { type: "itinerary", itinerary: payload as unknown as AssistantItinerary }
        : null;
    case "done":
      return { type: "done" };
    case "error":
      return { type: "error", code: toErrorCode(payload.code) };
    default:
      return null;
  }
}

/** Body of a JSON response: `{ok:true,data}` -> data (or the body itself when it is not wrapped). */
export function unwrapEnvelope<T>(body: unknown): T | null {
  if (!body || typeof body !== "object") return null;
  const record = body as { ok?: unknown; data?: unknown };
  if (record.ok === false) return null;
  if (record.ok === true && "data" in record) return (record.data ?? null) as T | null;
  return body as T;
}
