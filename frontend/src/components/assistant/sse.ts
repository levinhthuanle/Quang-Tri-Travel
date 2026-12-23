/**
 * Minimal Server-Sent Events parser for the trip assistant stream (POST /api/assistant/chat).
 * EventSource only does GET, so the stream is read from fetch() and parsed here. Handles events split across chunks,
 * several events in one chunk, `\r\n` / `\r` line endings, multi-line `data:` and `:` comment lines (keep-alives).
 */
export type SseMessage = { event: string; data: string };

export function createSseParser(onMessage: (message: SseMessage) => void) {
  let buffer = "";
  let event = "";
  let data: string[] = [];

  const dispatch = () => {
    if (data.length > 0) onMessage({ event: event || "message", data: data.join("\n") });
    event = "";
    data = [];
  };

  const line = (raw: string) => {
    if (raw === "") return dispatch();
    if (raw.startsWith(":")) return;
    const colon = raw.indexOf(":");
    const field = colon === -1 ? raw : raw.slice(0, colon);
    let value = colon === -1 ? "" : raw.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      // A trailing "\r" may be the first half of "\r\n": wait for the next chunk before deciding.
      const pattern = /\r\n|\r(?!$)|\n/g;
      let start = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(buffer))) {
        line(buffer.slice(start, match.index));
        start = match.index + match[0].length;
      }
      buffer = buffer.slice(start);
    },
    /** End of stream: a last event without its blank line is still delivered. */
    flush() {
      if (buffer.endsWith("\r")) buffer = buffer.slice(0, -1);
      if (buffer) line(buffer);
      buffer = "";
      dispatch();
    }
  };
}

/** Reads a fetch() body as SSE until it ends (or the request is aborted, which rejects with an AbortError). */
export async function readSseStream(body: ReadableStream<Uint8Array>, onMessage: (message: SseMessage) => void) {
  const parser = createSseParser(onMessage);
  const decoder = new TextDecoder();
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // `stream: true` keeps a multi-byte character split between chunks for the next read.
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.flush();
  } finally {
    reader.releaseLock();
  }
}
