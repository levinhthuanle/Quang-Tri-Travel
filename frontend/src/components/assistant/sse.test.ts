import { describe, expect, it } from "vitest";
import { createSseParser, readSseStream, type SseMessage } from "./sse";

function parse(chunks: string[]) {
  const out: SseMessage[] = [];
  const parser = createSseParser((m) => out.push(m));
  for (const chunk of chunks) parser.push(chunk);
  parser.flush();
  return out;
}

describe("createSseParser", () => {
  it("parses several events in one chunk", () => {
    expect(parse(['event: status\ndata: {"tool":"plan_trip"}\n\nevent: text\ndata: {"delta":"Hi"}\n\n'])).toEqual([
      { event: "status", data: '{"tool":"plan_trip"}' },
      { event: "text", data: '{"delta":"Hi"}' }
    ]);
  });

  it("joins an event split mid-line and mid-field across chunks", () => {
    expect(parse(["eve", "nt: text\nda", 'ta: {"delta":', '"a b"}\n', "\n"])).toEqual([
      { event: "text", data: '{"delta":"a b"}' }
    ]);
  });

  it("handles \\r\\n line endings, even when split between chunks", () => {
    expect(parse(["event: done\r", "\ndata: {}\r\n\r", "\n", "event: text\r\ndata: 1\r\n\r\n"])).toEqual([
      { event: "done", data: "{}" },
      { event: "text", data: "1" }
    ]);
  });

  it("ignores comments, joins multi-line data and defaults the event name", () => {
    expect(parse([": keep-alive\n\ndata: a\ndata: b\n\n"])).toEqual([{ event: "message", data: "a\nb" }]);
  });

  it("delivers a last event without the trailing blank line on flush", () => {
    expect(parse(["event: done\ndata: {}"])).toEqual([{ event: "done", data: "{}" }]);
  });

  it("does not leak the event name of an event without data into the next one", () => {
    expect(parse(["event: ping\n\ndata: x\n\n"])).toEqual([{ event: "message", data: "x" }]);
  });
});

describe("readSseStream", () => {
  it("decodes UTF-8 split across byte chunks", async () => {
    const bytes = new TextEncoder().encode('event: text\ndata: {"delta":"Đông Hà"}\n\n');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 5) controller.enqueue(bytes.slice(i, i + 5));
        controller.close();
      }
    });
    const out: SseMessage[] = [];
    await readSseStream(body, (m) => out.push(m));
    expect(out).toEqual([{ event: "text", data: '{"delta":"Đông Hà"}' }]);
  });
});
