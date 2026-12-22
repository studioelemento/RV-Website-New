export type RichTextNode =
  | { type: "text"; value: string }
  | { type: "element"; tag: AllowedTag; attrs: Record<string, string>; children: RichTextNode[] };

export type AllowedTag =
  | "p" | "h2" | "h3" | "h4"
  | "ul" | "ol" | "li"
  | "strong" | "b" | "em" | "i" | "u" | "br"
  | "table" | "thead" | "tbody" | "tr" | "th" | "td"
  | "a" | "img" | "blockquote";

const allowedTags = new Set<string>([
  "p", "h2", "h3", "h4",
  "ul", "ol", "li",
  "strong", "b", "em", "i", "u", "br",
  "table", "thead", "tbody", "tr", "th", "td",
  "a", "img", "blockquote",
]);

const voidTags = new Set<string>(["br", "img"]);
const dropContentTags = new Set<string>(["script", "style", "noscript", "template", "svg", "iframe", "object", "embed"]);

function mapTag(name: string): AllowedTag | null {
  const lower = name.toLowerCase();
  if (lower === "h1") return "h2";
  if (lower === "h5" || lower === "h6") return "h4";
  return allowedTags.has(lower) ? (lower as AllowedTag) : null;
}

export function decodeHtmlEntities(value: string): string {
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

function safeHref(raw: string): string | null {
  const trimmed = decodeHtmlEntities(raw).trim();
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

function safeImgSrc(raw: string): string | null {
  const trimmed = decodeHtmlEntities(raw).trim();
  if (!trimmed || trimmed.includes("..")) return null;
  if (/^\/(?:products|home|businesses|insights|brand|company|media\/catalogue)\/[a-z0-9][a-z0-9./_-]*$/i.test(trimmed)) {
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

function parseAttributes(rawAttrs: string, tag: AllowedTag): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? "";
    if (name.startsWith("on") || name === "style" || name === "class" || name === "id") continue;

    if (tag === "a" && name === "href") {
      const href = safeHref(rawValue);
      if (href) {
        attrs.href = href;
        if (href.startsWith("http://") || href.startsWith("https://")) {
          attrs.rel = "noopener noreferrer";
        }
      }
    } else if (tag === "img") {
      if (name === "src") {
        const src = safeImgSrc(rawValue);
        if (src) attrs.src = src;
      } else if (name === "alt") {
        attrs.alt = decodeHtmlEntities(rawValue).slice(0, 250);
      } else if ((name === "width" || name === "height") && /^[1-9][0-9]{0,3}$/.test(rawValue.trim())) {
        attrs[name] = rawValue.trim();
      }
    } else if ((tag === "th" || tag === "td")) {
      if ((name === "colspan" || name === "rowspan") && /^[1-9][0-9]?$/.test(rawValue.trim())) {
        attrs[name] = rawValue.trim();
      } else if (name === "scope" && (rawValue.trim() === "col" || rawValue.trim() === "row")) {
        attrs.scope = rawValue.trim();
      }
    }
  }
  if (tag === "img" && attrs.src && !("alt" in attrs)) {
    attrs.alt = "";
  }
  return attrs;
}

export function parseRichText(input: string | null | undefined): RichTextNode[] {
  if (!input) return [];
  const trimmed = input.trim();
  if (!trimmed) return [];

  // Strip HTML comments before parsing.
  const source = trimmed.replace(/<!--[\s\S]*?-->/g, "");
  const root: RichTextNode[] = [];
  const stack: { tag: AllowedTag; children: RichTextNode[] }[] = [];

  const append = (node: RichTextNode) => {
    if (stack.length > 0) stack[stack.length - 1].children.push(node);
    else root.push(node);
  };

  let index = 0;
  let droppedTag: string | null = null;
  const tokenPattern = /<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(source)) !== null) {
    if (match.index > index && !droppedTag) {
      const text = decodeHtmlEntities(source.slice(index, match.index));
      if (text) append({ type: "text", value: text });
    }
    index = tokenPattern.lastIndex;

    const isClosing = match[0].startsWith("</");
    const rawTag = match[1].toLowerCase();

    if (droppedTag) {
      if (isClosing && rawTag === droppedTag) droppedTag = null;
      continue;
    }

    if (!isClosing && dropContentTags.has(rawTag)) {
      if (!match[2].trim().endsWith("/")) droppedTag = rawTag;
      continue;
    }

    const mapped = mapTag(rawTag);
    if (!mapped) continue;

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === mapped) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const attrs = parseAttributes(match[2], mapped);
    if (mapped === "img" && !attrs.src) continue;
    if (mapped === "a" && !attrs.href) {
      // Unwrap unsafe links so inner text stays readable without an anchor.
      continue;
    }

    const element: RichTextNode = { type: "element", tag: mapped, attrs, children: [] };
    append(element);
    if (!voidTags.has(mapped) && !match[2].trim().endsWith("/")) {
      stack.push({ tag: mapped, children: element.children });
    }
  }

  if (index < source.length && !droppedTag) {
    const tail = decodeHtmlEntities(source.slice(index));
    if (tail) append({ type: "text", value: tail });
  }

  return root;
}

function serializeNodes(nodes: RichTextNode[]): string {
  return nodes.map((node) => {
    if (node.type === "text") return escapeHtml(node.value);
    const attrString = Object.entries(node.attrs)
      .map(([key, value]) => ` ${key}="${escapeHtml(value)}"`)
      .join("");
    if (voidTags.has(node.tag)) return `<${node.tag}${attrString}>`;
    return `<${node.tag}${attrString}>${serializeNodes(node.children)}</${node.tag}>`;
  }).join("");
}

export function sanitizeRichTextHtml(input: string | null | undefined): string | null {
  const nodes = parseRichText(input);
  if (!nodes.length) return null;
  const serialized = serializeNodes(nodes).trim();
  return serialized || null;
}
