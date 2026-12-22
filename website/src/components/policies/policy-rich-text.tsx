import type { ReactNode } from "react";
import { parseArticleRichText, type ArticleRichTextNode } from "@shared/article-rich-text";
import type { PolicyTocItem } from "@shared/policies";

function renderPolicyNode(
  node: ArticleRichTextNode,
  key: string,
  headingQueue: PolicyTocItem[],
): ReactNode {
  if (node.type === "text") return node.value;

  const { tag, attrs } = node;
  const isTableStructural = tag === "table" || tag === "thead" || tag === "tbody" || tag === "tr";
  const children = node.children
    .filter((child) => !(isTableStructural && child.type === "text" && child.value.trim() === ""))
    .map((child, index) => renderPolicyNode(child, `${key}-${index}`, headingQueue));

  switch (tag) {
    case "br":
      return <br key={key} />;
    case "hr":
      return <hr key={key} />;
    case "h2": {
      const next = headingQueue[0];
      const id = next?.level === 2 ? headingQueue.shift()?.id : undefined;
      return <h2 key={key} id={id}>{children}</h2>;
    }
    case "h3": {
      const next = headingQueue[0];
      const id = next?.level === 3 ? headingQueue.shift()?.id : undefined;
      return <h3 key={key} id={id}>{children}</h3>;
    }
    case "h4":
      return <h4 key={key}>{children}</h4>;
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
        <div key={key} className="policy-table-wrap">
          <table>{children}</table>
        </div>
      );
    case "th":
      return (
        <th
          key={key}
          colSpan={attrs.colspan ? Number(attrs.colspan) : undefined}
          rowSpan={attrs.rowspan ? Number(attrs.rowspan) : undefined}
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
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "thead":
      return <thead key={key}>{children}</thead>;
    case "tbody":
      return <tbody key={key}>{children}</tbody>;
    case "tr":
      return <tr key={key}>{children}</tr>;
    default:
      return <span key={key}>{children}</span>;
  }
}

export function PolicyRichText({
  html,
  headings,
}: {
  html: string;
  headings: PolicyTocItem[];
}) {
  const nodes = parseArticleRichText(html);
  const queue = [...headings];
  return (
    <div className="policy-richtext">
      {nodes.map((node, index) => renderPolicyNode(node, `pol-${index}`, queue))}
    </div>
  );
}
