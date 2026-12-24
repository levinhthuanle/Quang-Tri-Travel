"use client";

import { ArrowUp, Loader2, RotateCcw, Square, SquarePen } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { chatReducer, initialChatState, type ChatMessage } from "./chat-state";
import { ItineraryCard } from "./itinerary-card";
import { MarkdownLiteView } from "./markdown-lite-view";
import { SourceList } from "./source-list";
import { readSseStream } from "./sse";
import {
  decodeAssistantEvent,
  toErrorCode,
  unwrapEnvelope,
  type AssistantErrorCode,
  type AssistantTool,
  type StoredMessage
} from "./types";

const STORAGE_KEY = "vqt.assistant.conversationId";
const MAX_LENGTH = 1000;
/** Textarea grows up to ~4 lines (24px line height + 12px padding top and bottom). */
const MAX_INPUT_HEIGHT = 4 * 24 + 24;
const TOOLS: readonly AssistantTool[] = ["search_catalog", "get_place", "list_areas", "plan_trip"];

type Props = {
  enabled: boolean;
  remainingToday: number | null;
  examples: string[];
  /** `?q=` from the homepage: sent once on load, then removed from the URL. */
  initialQuestion: string | null;
};

function readStoredId() {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeId(id: string | null) {
  try {
    if (id) window.sessionStorage.setItem(STORAGE_KEY, id);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode without storage: the chat simply won't survive a reload.
  }
}

function httpErrorCode(status: number, body: unknown): AssistantErrorCode {
  const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
  if (typeof code === "string" && code !== "INTERNAL") {
    if (code === "VALIDATION_FAILED") return "BAD_REQUEST";
    return toErrorCode(code);
  }
  if (status === 429) return "RATE_LIMITED";
  if (status === 503) return "ASSISTANT_DISABLED";
  if (status === 400 || status === 422) return "BAD_REQUEST";
  return "PROVIDER_ERROR";
}

let messageCounter = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now()}-${(messageCounter += 1)}`;

/**
 * The AI half of the trip planner (specs/007-ai-trip-assistant): a streaming chat over POST /api/assistant/chat.
 * The conversation id lives in sessionStorage so a reload restores the chat; "New conversation" deletes it.
 */
export function TripAssistantChat({ enabled: initiallyEnabled, remainingToday, examples, initialQuestion }: Props) {
  const t = useTranslations("tours.assistant");
  const locale = useLocale();
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  const [enabled, setEnabled] = useState(initiallyEnabled);
  const [remaining, setRemaining] = useState(remainingToday);
  const [draft, setDraft] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const conversationRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const started = useRef(false);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, MAX_LENGTH);
      if (!text || abortRef.current) return;
      const controller = new AbortController();
      abortRef.current = controller;
      stickToBottom.current = true;
      dispatch({ type: "send", text, userId: nextId("user"), assistantId: nextId("assistant") });
      setRemaining((value) => (value === null ? value : Math.max(0, value - 1)));

      try {
        const response = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "text/event-stream" },
          body: JSON.stringify({ conversationId: conversationRef.current, message: text, locale }),
          signal: controller.signal
        });
        const isStream = response.headers.get("content-type")?.includes("text/event-stream");
        if (!response.ok || !isStream || !response.body) {
          const code = httpErrorCode(response.status, await response.json().catch(() => null));
          if (code === "ASSISTANT_DISABLED") setEnabled(false);
          dispatch({ type: "fail", code });
          return;
        }
        await readSseStream(response.body, (message) => {
          const event = decodeAssistantEvent(message);
          if (!event) return;
          if (event.type === "conversation") {
            conversationRef.current = event.conversationId;
            storeId(event.conversationId);
          }
          if (event.type === "error" && event.code === "ASSISTANT_DISABLED") setEnabled(false);
          dispatch({ type: "event", event });
        });
        dispatch({ type: "end" });
      } catch {
        dispatch(controller.signal.aborted ? { type: "stop" } : { type: "fail", code: "NETWORK" });
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [locale]
  );

  // On load: restore the stored conversation, then send `?q=` once (and drop it from the URL so refresh won't resend).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    if (url.searchParams.has("q")) {
      url.searchParams.delete("q");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    const storedId = readStoredId();
    void (async () => {
      if (storedId) {
        try {
          const response = await fetch(`/api/assistant/conversations/${encodeURIComponent(storedId)}`);
          const data = response.ok
            ? unwrapEnvelope<{ conversationId: string; messages: StoredMessage[] }>(await response.json())
            : null;
          if (data && Array.isArray(data.messages)) {
            conversationRef.current = data.conversationId ?? storedId;
            dispatch({ type: "restore", conversationId: conversationRef.current, messages: data.messages });
          } else if (response.status === 404) {
            storeId(null);
          }
        } catch {
          // Restoring is best effort; a fresh chat is fine.
        }
      }
      if (initialQuestion && initiallyEnabled) void send(initialQuestion);
    })();
  }, [initialQuestion, initiallyEnabled, send]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Follow the answer while the visitor is at the bottom of the chat; never scroll the page itself.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [state.messages, state.status]);

  function onScroll() {
    const list = listRef.current;
    if (list) stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
  }

  function resize() {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, MAX_INPUT_HEIGHT)}px`;
    input.style.overflowY = input.scrollHeight > MAX_INPUT_HEIGHT ? "auto" : "hidden";
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (state.streaming || !draft.trim()) return;
    void send(draft);
    setDraft("");
    requestAnimationFrame(resize);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function newChat() {
    abortRef.current?.abort();
    const id = conversationRef.current;
    if (id) void fetch(`/api/assistant/conversations/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
    storeId(null);
    conversationRef.current = null;
    dispatch({ type: "reset" });
    setDraft("");
    inputRef.current?.focus();
  }

  function retry(message: ChatMessage) {
    const index = state.messages.indexOf(message);
    const question = state.messages.slice(0, index).findLast((m) => m.role === "user")?.text;
    if (question) void send(question);
  }

  const last = state.messages.at(-1);
  const statusLabel = state.streaming
    ? state.status && (TOOLS as readonly string[]).includes(state.status)
      ? t(`status.${state.status as AssistantTool}`)
      : !last?.text
        ? t("status.thinking")
        : null
    : null;

  return (
    <section aria-label={t("label")} className="rounded-[28px] bg-[#151842] p-4 text-white md:p-6" id="tro-ly">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <h2 className="flex items-center gap-2 font-semibold">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-[#ffc93c] text-[#151842]">
            ✦
          </span>
          {t("name")}
        </h2>
        <div className="flex items-center gap-2">
          {!enabled ? (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">{t("disabled.badge")}</span>
          ) : remaining !== null ? (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
              {t("remaining", { count: remaining })}
            </span>
          ) : null}
          {state.messages.length > 0 ? (
            <button
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-white/25 transition hover:bg-white hover:text-[#151842] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc93c]"
              onClick={newChat}
              type="button"
            >
              <SquarePen aria-hidden="true" className="size-3.5" />
              {t("newChat")}
            </button>
          ) : null}
        </div>
      </div>

      <div
        aria-busy={state.streaming}
        aria-label={t("messages")}
        aria-live="polite"
        className="-mx-1 mt-4 flex max-h-[min(65vh,640px)] flex-col gap-3 overflow-y-auto overscroll-contain px-1 pb-1"
        onScroll={onScroll}
        ref={listRef}
        role="log"
      >
        <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white px-4 py-3 leading-6 text-[#151842] md:max-w-[70%]">
          {enabled ? (
            t("greeting")
          ) : (
            <>
              <p className="font-semibold">{t("disabled.title")}</p>
              <p className="mt-1">{t("disabled.body")}</p>
            </>
          )}
        </div>

        {state.messages.map((message) =>
          message.role === "user" ? (
            <div
              className="ml-auto max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-[#ffc93c] px-4 py-3 leading-6 text-[#151842] md:max-w-[70%]"
              key={message.id}
            >
              <span className="sr-only">{t("you")}: </span>
              {message.text}
            </div>
          ) : (
            <AssistantBubble
              key={message.id}
              message={message}
              onRetry={() => retry(message)}
              retryDisabled={state.streaming}
            />
          )
        )}

        {statusLabel ? (
          <p className="flex items-center gap-2 text-sm text-white/75" role="status">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            {statusLabel}
          </p>
        ) : null}
      </div>

      {enabled && state.messages.length === 0 && examples.length > 0 ? (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">{t("examplesLabel")}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {examples.map((example) => (
              <li key={example}>
                <button
                  className="rounded-full px-4 py-2 text-left text-sm ring-1 ring-white/25 transition hover:bg-white hover:text-[#151842] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc93c]"
                  onClick={() => {
                    void send(example);
                    inputRef.current?.focus();
                  }}
                  type="button"
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {enabled ? (
        <>
          <form className="mt-4 flex items-end gap-2" onSubmit={submit}>
            <label className="sr-only" htmlFor="assistant-input">
              {t("askLabel")}
            </label>
            <textarea
              className="min-h-12 min-w-0 flex-1 resize-none overflow-hidden rounded-[24px] placeholder-shown:text-ellipsis placeholder-shown:whitespace-nowrap bg-white/10 px-5 py-3 leading-6 text-white ring-1 ring-white/20 placeholder:text-white/55 focus:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              id="assistant-input"
              maxLength={MAX_LENGTH}
              onChange={(event) => {
                setDraft(event.target.value);
                resize();
              }}
              onKeyDown={onKeyDown}
              placeholder={t("placeholder")}
              ref={inputRef}
              rows={1}
              value={draft}
            />
            {state.streaming ? (
              <button
                className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-white px-5 font-semibold text-[#151842] transition hover:bg-[#ffc93c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc93c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151842]"
                onClick={() => abortRef.current?.abort()}
                type="button"
              >
                <Square aria-hidden="true" className="size-3.5 fill-current" />
                {t("stop")}
              </button>
            ) : (
              <button
                className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[#ffc93c] px-5 font-semibold text-[#151842] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#151842]"
                disabled={!draft.trim()}
                type="submit"
              >
                <ArrowUp aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">{t("send")}</span>
                <span className="sr-only sm:hidden">{t("send")}</span>
              </button>
            )}
          </form>
          <p className="mt-3 text-xs leading-5 text-white/60">
            {t.rich("privacy", {
              link: (chunks) => (
                <Link className="underline underline-offset-2 hover:text-white" href="/privacy">
                  {chunks}
                </Link>
              )
            })}
          </p>
        </>
      ) : null}
    </section>
  );
}

function AssistantBubble({
  message,
  onRetry,
  retryDisabled
}: {
  message: ChatMessage;
  onRetry: () => void;
  retryDisabled: boolean;
}) {
  const t = useTranslations("tours.assistant");
  const hasText = message.text.trim().length > 0;
  const showBubble = hasText || message.error || message.stopped;
  if (!showBubble && !message.itinerary && message.sources.length === 0) {
    // Waiting for the first words: the status line below says what is happening.
    return null;
  }

  return (
    <div className="flex flex-col items-start">
      {showBubble ? (
        <div className="max-w-[90%] break-words rounded-2xl rounded-tl-sm bg-white px-4 py-3 leading-6 text-[#151842] md:max-w-[70%]">
          <span className="sr-only">{t("assistant")}: </span>
          {hasText ? <MarkdownLiteView text={message.text} /> : null}
          {message.stopped ? (
            <p className={`text-sm italic text-[#151842]/60 ${hasText ? "mt-2" : ""}`}>{t("stopped")}</p>
          ) : null}
          {message.error ? (
            <div className={hasText ? "mt-2" : ""}>
              <p className="text-sm text-rose-700" role="alert">
                {t(`errors.${message.error}`)}
              </p>
              {message.error !== "ASSISTANT_DISABLED" && message.error !== "BAD_REQUEST" ? (
                <button
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-[#151842]/25 transition hover:bg-[#151842] hover:text-white disabled:opacity-50"
                  disabled={retryDisabled}
                  onClick={onRetry}
                  type="button"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5" />
                  {t("retry")}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {message.itinerary ? <ItineraryCard itinerary={message.itinerary} /> : null}
      <SourceList items={message.sources} />
    </div>
  );
}
