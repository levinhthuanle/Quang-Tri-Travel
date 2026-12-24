import { describe, expect, it } from "vitest";
import { parseInline, parseMarkdownLite } from "./markdown-lite";

describe("parseInline", () => {
  it("splits bold runs", () => {
    expect(parseInline("Ăn **bún bò** rồi **đi biển**.")).toEqual([
      { text: "Ăn ", bold: false },
      { text: "bún bò", bold: true },
      { text: " rồi ", bold: false },
      { text: "đi biển", bold: true },
      { text: ".", bold: false }
    ]);
  });

  it("keeps an unclosed ** as text (e.g. while streaming)", () => {
    expect(parseInline("a **b")).toEqual([{ text: "a **b", bold: false }]);
  });

  it("keeps HTML as literal text", () => {
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([
      { text: "<img src=x onerror=alert(1)>", bold: false }
    ]);
  });
});

describe("parseMarkdownLite", () => {
  it("parses paragraphs with line breaks, lists and headings", () => {
    const blocks = parseMarkdownLite(
      "## Ngày 1\nSáng đi biển.\nTrưa ăn hải sản.\n\n- Một\n- **Hai**\n\n1. A\n2. B\nSau cùng"
    );
    expect(blocks).toEqual([
      { type: "heading", line: [{ text: "Ngày 1", bold: false }] },
      {
        type: "paragraph",
        lines: [[{ text: "Sáng đi biển.", bold: false }], [{ text: "Trưa ăn hải sản.", bold: false }]]
      },
      { type: "list", ordered: false, items: [[{ text: "Một", bold: false }], [{ text: "Hai", bold: true }]] },
      { type: "list", ordered: true, items: [[{ text: "A", bold: false }], [{ text: "B", bold: false }]] },
      { type: "paragraph", lines: [[{ text: "Sau cùng", bold: false }]] }
    ]);
  });

  it("normalises \\r\\n and ignores blank runs", () => {
    expect(parseMarkdownLite("a\r\n\r\n\r\nb")).toEqual([
      { type: "paragraph", lines: [[{ text: "a", bold: false }]] },
      { type: "paragraph", lines: [[{ text: "b", bold: false }]] }
    ]);
  });

  it("returns nothing for empty text", () => {
    expect(parseMarkdownLite("  \n ")).toEqual([]);
  });
});
