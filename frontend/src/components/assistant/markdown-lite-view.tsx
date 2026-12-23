import { Fragment } from "react";
import { parseMarkdownLite, type InlineLine } from "./markdown-lite";

function Line({ line }: { line: InlineLine }) {
  return line.map((part, index) =>
    part.bold ? (
      <strong className="font-semibold" key={index}>
        {part.text}
      </strong>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    )
  );
}

/** Renders the assistant's light markdown as React text nodes (escaped by React; no raw HTML). */
export function MarkdownLiteView({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2">
      {parseMarkdownLite(text).map((block, index) => {
        if (block.type === "heading") {
          return (
            <p className="font-semibold" key={index}>
              <Line line={block.line} />
            </p>
          );
        }
        if (block.type === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`} key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Line line={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={index}>
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                <Line line={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
