import type { ReactNode } from "react";
import {
  parseArticleRichText,
  safeArticleVideoEmbedSrc,
  type ArticleRichTextNode,
} from "@shared/article-rich-text";
import { ArticleVideoEmbed } from "./article-video-embed";

function renderArticleNode(node: ArticleRichTextNode, key: string): ReactNode {
  if (node.type === "text") return node.value;

  const { tag, attrs } = node;
  const isTableStructural = tag === "table" || tag === "thead" || tag === "tbody" || tag === "tr";
  const children = node.children
    .filter((child) => !(isTableStructural && child.type === "text" && child.value.trim() === ""))
    .map((child, index) => renderArticleNode(child, `${key}-${index}`));

  switch (tag) {
    case "br":
      return <br key={key} />;
    case "hr":
      return <hr key={key} />;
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
    case "iframe": {
      const safeSrc = attrs.src ? safeArticleVideoEmbedSrc(attrs.src) : null;
      if (!safeSrc) return null;
      return <ArticleVideoEmbed key={key} src={safeSrc} title={attrs.title || "Embedded video"} />;
    }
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
        <div key={key} className="article-table-wrap">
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
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "figure":
      return <figure key={key}>{children}</figure>;
    case "figcaption":
      return <figcaption key={key}>{children}</figcaption>;
    case "thead":
      return <thead key={key}>{children}</thead>;
    case "tbody":
      return <tbody key={key}>{children}</tbody>;
    case "tr":
      return <tr key={key}>{children}</tr>;
  }
}

export function ArticleRichText({
  html,
  className = "",
}: {
  html: string | null | undefined;
  className?: string;
}) {
  const nodes = parseArticleRichText(html ?? "");
  if (nodes.length === 0) return null;

  return (
    <div className={`article-richtext ${className}`.trim()}>
      {nodes.map((node, index) => renderArticleNode(node, `art-rt-${index}`))}
    </div>
  );
}
