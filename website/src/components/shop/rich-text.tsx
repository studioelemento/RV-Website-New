import type { ReactNode } from "react";
import { parseRichText, type RichTextNode } from "@shared/rich-text";

function renderNode(node: RichTextNode, key: string): ReactNode {
  if (node.type === "text") return node.value;

  const children = node.children.map((child, index) => renderNode(child, `${key}-${index}`));
  const { tag, attrs } = node;

  switch (tag) {
    case "br":
      return <br key={key} />;
    case "img":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={key}
          src={attrs.src}
          alt={attrs.alt ?? ""}
          loading="lazy"
          width={attrs.width ? Number(attrs.width) : undefined}
          height={attrs.height ? Number(attrs.height) : undefined}
        />
      );
    case "a": {
      const external = attrs.href?.startsWith("http://") || attrs.href?.startsWith("https://");
      return (
        <a
          key={key}
          href={attrs.href}
          className="rv-text-link"
          rel={external ? "noopener noreferrer" : undefined}
          target={external ? "_blank" : undefined}
        >
          {children}
        </a>
      );
    }
    case "table":
      return (
        <div key={key} className="pdp-richtext-table-wrap">
          <table>{children}</table>
        </div>
      );
    case "th":
      return (
        <th
          key={key}
          colSpan={attrs.colspan ? Number(attrs.colspan) : undefined}
          rowSpan={attrs.rowspan ? Number(attrs.rowspan) : undefined}
          scope={attrs.scope as "col" | "row" | undefined}
        >
          {children}
        </th>
      );
    case "td":
      return (
        <td
          key={key}
          colSpan={attrs.colspan ? Number(attrs.colspan) : undefined}
          rowSpan={attrs.rowspan ? Number(attrs.rowspan) : undefined}
        >
          {children}
        </td>
      );
    case "p":
      return <p key={key}>{children}</p>;
    case "h2":
      return <h2 key={key}>{children}</h2>;
    case "h3":
      return <h3 key={key}>{children}</h3>;
    case "h4":
      return <h4 key={key}>{children}</h4>;
    case "ul":
      return <ul key={key}>{children}</ul>;
    case "ol":
      return <ol key={key}>{children}</ol>;
    case "li":
      return <li key={key}>{children}</li>;
    case "strong":
      return <strong key={key}>{children}</strong>;
    case "b":
      return <b key={key}>{children}</b>;
    case "em":
      return <em key={key}>{children}</em>;
    case "i":
      return <i key={key}>{children}</i>;
    case "u":
      return <u key={key}>{children}</u>;
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "thead":
      return <thead key={key}>{children}</thead>;
    case "tbody":
      return <tbody key={key}>{children}</tbody>;
    case "tr":
      return <tr key={key}>{children}</tr>;
  }
}

export function RichText({ html, className = "" }: { html: string | null | undefined; className?: string }) {
  const nodes = parseRichText(html);
  if (!nodes.length) return null;

  return (
    <div className={`pdp-richtext ${className}`}>
      {nodes.map((node, index) =>
        node.type === "text"
          ? node.value.trim() ? <p key={`t-${index}`}>{node.value}</p> : null
          : renderNode(node, `n-${index}`),
      )}
    </div>
  );
}
