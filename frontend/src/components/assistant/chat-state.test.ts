import { describe, expect, it } from "vitest";
import { chatReducer, initialChatState, type ChatAction, type ChatState } from "./chat-state";
import { decodeAssistantEvent, unwrapEnvelope } from "./types";

const run = (actions: ChatAction[], from: ChatState = initialChatState) => actions.reduce(chatReducer, from);
const send: ChatAction = { type: "send", text: "2 ngày ở Vĩnh Linh", userId: "u1", assistantId: "a1" };

describe("chatReducer", () => {
  it("streams text into the assistant bubble and clears the status line", () => {
    const state = run([
      send,
      { type: "event", event: { type: "conversation", conversationId: "c1" } },
      { type: "event", event: { type: "status", tool: "plan_trip" } }
    ]);
    expect(state.status).toBe("plan_trip");
    expect(state.streaming).toBe(true);
    const next = run(
      [
        { type: "event", event: { type: "text", delta: "Chào " } },
        { type: "event", event: { type: "text", delta: "bạn" } },
        { type: "event", event: { type: "done" } }
      ],
      state
    );
    expect(next.conversationId).toBe("c1");
    expect(next.messages.map((m) => [m.role, m.text])).toEqual([
      ["user", "2 ngày ở Vĩnh Linh"],
      ["assistant", "Chào bạn"]
    ]);
    expect(next.streaming).toBe(false);
    expect(next.status).toBeNull();
  });

  it("dedupes sources and keeps the itinerary", () => {
    const source = {
      kind: "place" as const,
      slug: "a",
      title: "A",
      areaName: null,
      href: "/places/a",
      mapsUrl: null,
      image: null
    };
    const state = run([
      send,
      { type: "event", event: { type: "sources", items: [source] } },
      { type: "event", event: { type: "sources", items: [source, { ...source, slug: "b" }] } }
    ]);
    expect(state.messages[1].sources.map((s) => s.slug)).toEqual(["a", "b"]);
  });

  it("marks errors, stops and silent stream ends", () => {
    expect(run([send, { type: "event", event: { type: "error", code: "RATE_LIMITED" } }]).messages[1].error).toBe(
      "RATE_LIMITED"
    );
    const stopped = run([send, { type: "event", event: { type: "text", delta: "x" } }, { type: "stop" }]);
    expect(stopped.messages[1].stopped).toBe(true);
    expect(stopped.streaming).toBe(false);
    expect(run([send, { type: "end" }]).messages[1].error).toBe("NETWORK");
    const partial = run([send, { type: "event", event: { type: "text", delta: "x" } }, { type: "end" }]);
    expect(partial.messages[1].error).toBeNull();
    expect(partial.streaming).toBe(false);
  });

  it("restores a stored conversation and resets", () => {
    const state = run([
      {
        type: "restore",
        conversationId: "c9",
        messages: [
          { role: "user", text: "hi" },
          { role: "assistant", text: "yo" }
        ]
      }
    ]);
    expect(state.conversationId).toBe("c9");
    expect(state.messages[1]).toMatchObject({ role: "assistant", text: "yo", sources: [], itinerary: null });
    expect(chatReducer(state, { type: "reset" })).toEqual(initialChatState);
  });
});

describe("decodeAssistantEvent", () => {
  it("decodes known events and ignores broken or unknown ones", () => {
    expect(decodeAssistantEvent({ event: "text", data: '{"delta":"a"}' })).toEqual({ type: "text", delta: "a" });
    expect(decodeAssistantEvent({ event: "done", data: "{}" })).toEqual({ type: "done" });
    expect(decodeAssistantEvent({ event: "error", data: '{"code":"WHAT"}' })).toEqual({
      type: "error",
      code: "PROVIDER_ERROR"
    });
    expect(decodeAssistantEvent({ event: "text", data: "{oops" })).toBeNull();
    expect(decodeAssistantEvent({ event: "ping", data: "{}" })).toBeNull();
  });
});

describe("unwrapEnvelope", () => {
  it("unwraps {ok,data} and passes bare bodies through", () => {
    expect(unwrapEnvelope({ ok: true, data: { tourId: "t" } })).toEqual({ tourId: "t" });
    expect(unwrapEnvelope({ tourId: "t" })).toEqual({ tourId: "t" });
    expect(unwrapEnvelope({ ok: false, error: { code: "X" } })).toBeNull();
  });
});
