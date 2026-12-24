/**
 * State of the assistant chat as a pure reducer, so streaming behaviour (deltas, status, errors, stop) is testable
 * without a browser.
 */
import type { AssistantErrorCode, AssistantEvent, AssistantItinerary, AssistantSource, StoredMessage } from "./types";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources: AssistantSource[];
  itinerary: AssistantItinerary | null;
  error: AssistantErrorCode | null;
  /** The visitor pressed Stop before the answer ended. */
  stopped: boolean;
};

export type ChatState = {
  conversationId: string | null;
  messages: ChatMessage[];
  streaming: boolean;
  /** Tool the assistant is running right now (live status line), or null. */
  status: string | null;
};

export type ChatAction =
  | { type: "restore"; conversationId: string; messages: StoredMessage[] }
  | { type: "send"; text: string; userId: string; assistantId: string }
  | { type: "event"; event: AssistantEvent }
  | { type: "fail"; code: AssistantErrorCode }
  | { type: "stop" }
  | { type: "end" }
  | { type: "reset" };

export const initialChatState: ChatState = { conversationId: null, messages: [], streaming: false, status: null };

function message(id: string, role: ChatMessage["role"], text = ""): ChatMessage {
  return { id, role, text, sources: [], itinerary: null, error: null, stopped: false };
}

/** Applies `update` to the assistant bubble being streamed (always the last message). */
function updateLast(state: ChatState, update: (last: ChatMessage) => ChatMessage): ChatState {
  const last = state.messages.at(-1);
  if (!last || last.role !== "assistant") return state;
  return { ...state, messages: [...state.messages.slice(0, -1), update(last)] };
}

function mergeSources(current: AssistantSource[], incoming: AssistantSource[]) {
  const seen = new Set(current.map((s) => `${s.kind}:${s.slug}`));
  const added = incoming.filter((s) => {
    const key = `${s.kind}:${s.slug}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...current, ...added];
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "restore":
      return {
        ...initialChatState,
        conversationId: action.conversationId,
        messages: action.messages.map((m, index) => ({
          ...message(`restored-${index}`, m.role, m.text),
          sources: m.sources ?? [],
          itinerary: m.itinerary ?? null
        }))
      };
    case "send":
      return {
        ...state,
        streaming: true,
        status: null,
        messages: [
          ...state.messages,
          message(action.userId, "user", action.text),
          message(action.assistantId, "assistant")
        ]
      };
    case "event": {
      const event = action.event;
      switch (event.type) {
        case "conversation":
          return { ...state, conversationId: event.conversationId };
        case "status":
          return { ...state, status: event.tool };
        case "text":
          return { ...updateLast(state, (last) => ({ ...last, text: last.text + event.delta })), status: null };
        case "sources":
          return updateLast(state, (last) => ({ ...last, sources: mergeSources(last.sources, event.items) }));
        case "itinerary":
          return updateLast(state, (last) => ({ ...last, itinerary: event.itinerary }));
        case "done":
          return { ...state, streaming: false, status: null };
        case "error":
          return chatReducer(state, { type: "fail", code: event.code });
      }
      return state;
    }
    case "fail":
      return { ...updateLast(state, (last) => ({ ...last, error: action.code })), streaming: false, status: null };
    case "stop":
      return { ...updateLast(state, (last) => ({ ...last, stopped: true })), streaming: false, status: null };
    case "end": {
      // Stream closed without `done`/`error`: an empty answer means something broke on the way.
      if (!state.streaming) return state;
      const last = state.messages.at(-1);
      const empty = last?.role === "assistant" && !last.text && !last.itinerary && !last.error;
      return empty
        ? chatReducer(state, { type: "fail", code: "NETWORK" })
        : { ...state, streaming: false, status: null };
    }
    case "reset":
      return initialChatState;
  }
}
