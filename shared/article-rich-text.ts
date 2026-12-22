export type ArticleRichTextNode =
  | { type: "text"; value: string }
  | { type: "element"; tag: ArticleAllowedTag; attrs: Record<string, string>; children: ArticleRichTextNode[] };

export type ArticleAllowedTag =
  | "p" | "h2" | "h3" | "h4"
  | "ul" | "ol" | "li"
  | "strong" | "b" | "em" | "i" | "br" | "hr"
  | "table" | "thead" | "tbody" | "tr" | "th" | "td"
  | "a" | "img" | "blockquote" | "figure" | "figcaption" | "iframe";

const allowedTags = new Set<string>([
  "p", "h2", "h3", "h4",
  "ul", "ol", "li",
  "strong", "b", "em", "i", "br", "hr",
  "table", "thead", "tbody", "tr", "th", "td",
  "a", "img", "blockquote", "figure", "figcaption", "iframe",
]);

const voidTags = new Set<string>(["br", "img", "hr"]);
const dropContentTags = new Set<string>([
  "script", "style", "noscript", "template", "svg", "object", "embed", "form", "input", "textarea", "select", "button",
]);

function mapTag(name: string): ArticleAllowedTag | null {
  const lower = name.toLowerCase();
  if (lower === "h1") return "h2";
  if (lower === "h5" || lower === "h6") return "h4";
  return allowedTags.has(lower) ? (lower as ArticleAllowedTag) : null;
}

export function decodeArticleHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeArticleHref(raw: string): string | null {
  const trimmed = decodeArticleHtmlEntities(raw).trim();
  if (!trimmed || /[\u0000-\u0020]/.test(trimmed)) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("..")) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function safeArticleImgSrc(raw: string): string | null {
  const trimmed = decodeArticleHtmlEntities(raw).trim();
  if (!trimmed || trimmed.includes("..")) return null;
  if (/^\/(?:products|home|businesses|insights|brand|company)\/[a-z0-9][a-z0-9./_-]*$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed);
    if (
      url.protocol === "https:"
      && !url.username
      && !url.password
      && !url.port
      && ["rvbrothers.in", "www.rvbrothers.in"].includes(url.hostname)
      && url.pathname.startsWith("/wp-content/uploads/")
    ) {
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function safeArticleVideoEmbedSrc(raw: string): string | null {
  const trimmed = decodeArticleHtmlEntities(raw).trim();
  if (!trimmed || /[\u0000-\u0020]/.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (
      (url.hostname === "www.youtube-nocookie.com" || url.hostname === "www.youtube.com")
      && /^\/embed\/[a-zA-Z0-9_-]{6,32}$/.test(url.pathname)
    ) {
      return `https://www.youtube-nocookie.com${url.pathname}`;
    }
    if (
      url.hostname === "player.vimeo.com"
      && /^\/video\/\d{4,16}$/.test(url.pathname)
    ) {
      return `https://player.vimeo.com${url.pathname}`;
    }
    return null;
  } catch {
    return null;
  }
}

function parseAttributes(rawAttrs: string, tag: ArticleAllowedTag): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? "";
    if (name.startsWith("on") || name === "style" || name === "class" || name === "id" || name === "srcdoc") continue;

    if (tag === "a" && name === "href") {
      const href = safeArticleHref(rawValue);
      if (href) {
        attrs.href = href;
        if (href.startsWith("http://") || href.startsWith("https://")) {
          attrs.rel = "noopener noreferrer";
        }
      }
    } else if (tag === "img") {
      if (name === "src") {
        const src = safeArticleImgSrc(rawValue);
        if (src) attrs.src = src;
      } else if (name === "alt") {
        attrs.alt = decodeArticleHtmlEntities(rawValue).slice(0, 250);
      } else if ((name === "width" || name === "height") && /^\d{1,4}$/.test(rawValue)) {
        attrs[name] = rawValue;
      }
    } else if (tag === "iframe") {
      if (name === "src") {
        const src = safeArticleVideoEmbedSrc(rawValue);
        if (src) attrs.src = src;
      } else if (name === "title") {
        attrs.title = decodeArticleHtmlEntities(rawValue).slice(0, 140);
      }
    } else if ((tag === "th" || tag === "td") && (name === "colspan" || name === "rowspan") && /^[1-9]\d?$/.test(rawValue)) {
      attrs[name] = rawValue;
    }
  }

  if (tag === "iframe" && attrs.src) {
    attrs.loading = "lazy";
    attrs.referrerpolicy = "strict-origin-when-cross-origin";
    attrs.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    if (!attrs.title) attrs.title = "Embedded video";
  }

  return attrs;
}

export function parseArticleRichText(html: string): ArticleRichTextNode[] {
  const root: ArticleRichTextNode[] = [];
  const stack: { tag: ArticleAllowedTag | null; children: ArticleRichTextNode[] }[] = [
    { tag: null, children: root },
  ];
  const tokenPattern = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>|([^<]+)/g;
  let droppedDepth = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(html)) !== null) {
    if (match[0].startsWith("<!--")) continue;
    if (match[3] !== undefined) {
      if (droppedDepth === 0) {
        const text = decodeArticleHtmlEntities(match[3]);
        if (text) stack[stack.length - 1].children.push({ type: "text", value: text });
      }
      continue;
    }

    const isClosing = match[0].startsWith("</");
    const rawName = match[1].toLowerCase();
    const rawAttrs = match[2] ?? "";

    if (dropContentTags.has(rawName)) {
      if (isClosing) droppedDepth = Math.max(0, droppedDepth - 1);
      else if (!rawAttrs.trim().endsWith("/")) droppedDepth += 1;
      continue;
    }
    if (droppedDepth > 0) continue;

    const tag = mapTag(rawName);
    if (!tag) continue;

    if (isClosing) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }

    const attrs = parseAttributes(rawAttrs, tag);
    if (tag === "img" && !attrs.src) continue;
    if (tag === "iframe" && !attrs.src) continue;
    const node: ArticleRichTextNode = { type: "element", tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);

    if (!voidTags.has(tag) && !rawAttrs.trim().endsWith("/")) {
      stack.push({ tag, children: node.children });
    }
  }

  return root;
}

function serializeArticleNodes(nodes: ArticleRichTextNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return escapeHtml(node.value);
      if (node.tag === "a" && !node.attrs.href) return serializeArticleNodes(node.children);
      if (node.tag === "iframe" && !node.attrs.src) return "";

      const attrs = Object.entries(node.attrs)
        .map(([key, value]) => ` ${key}="${escapeHtml(value)}"`)
        .join("");

      if (voidTags.has(node.tag)) return `<${node.tag}${attrs} />`;
      return `<${node.tag}${attrs}>${serializeArticleNodes(node.children)}</${node.tag}>`;
    })
    .join("");
}

export function sanitizeArticleRichTextHtml(html: string): string {
  return serializeArticleNodes(parseArticleRichText(html)).trim();
}

export function articlePlainTextLength(html: string): number {
  const nodes = parseArticleRichText(html);
  const walk = (list: ArticleRichTextNode[]): number =>
    list.reduce((acc, n) => acc + (n.type === "text" ? n.value.trim().length : walk(n.children)), 0);
  return walk(nodes);
}
