/**
 * The light markdown the assistant writes (paragraphs, **bold**, "- " / "1. " lists, "#" headings, line breaks),
 * parsed into plain data. The renderer turns it into React elements, so model text is never injected as HTML:
 * anything else (tags, links, tables) shows up as literal text.
 */
export type Inline = { text: string; bold: boolean };
/** One visual line; lines of a paragraph are separated by <br>. */
export type InlineLine = Inline[];
export type Block =
  | { type: "paragraph"; lines: InlineLine[] }
  | { type: "heading"; line: InlineLine }
  | { type: "list"; ordered: boolean; items: InlineLine[] };

export function parseInline(text: string): InlineLine {
  const parts: Inline[] = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), bold: false });
    parts.push({ text: match[1], bold: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts;
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

export function parseMarkdownLite(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: InlineLine[] | null = null;
  let list: Extract<Block, { type: "list" }> | null = null;

  const close = () => {
    if (paragraph) blocks.push({ type: "paragraph", lines: paragraph });
    if (list) blocks.push(list);
    paragraph = null;
    list = null;
  };

  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      close();
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      close();
      blocks.push({ type: "heading", line: parseInline(heading[1]) });
      continue;
    }
    const bullet = line.match(BULLET);
    const numbered = bullet ? null : line.match(NUMBERED);
    const item = bullet ?? numbered;
    if (item) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        close();
        list = { type: "list", ordered, items: [] };
      }
      list.items.push(parseInline(item[1]));
      continue;
    }
    if (list) {
      close();
    }
    paragraph = paragraph ?? [];
    paragraph.push(parseInline(line.trim()));
  }
  close();
  return blocks;
}
