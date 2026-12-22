import { parseArticleRichText, type ArticleRichTextNode } from "@shared/article-rich-text";
import type { BusinessDivisionKey } from "@shared/articles";

const WORDS_PER_MINUTE = 210;

function collectText(nodes: ArticleRichTextNode[], parts: string[]): void {
  for (const node of nodes) {
    if (node.type === "text") {
      parts.push(node.value);
    } else {
      collectText(node.children, parts);
    }
  }
}

export function calculateArticleReadingMinutes(contentHtml: string | null | undefined): number | null {
  if (!contentHtml) return null;
  const nodes = parseArticleRichText(contentHtml);
  const parts: string[] = [];
  collectText(nodes, parts);
  const text = parts.join(" ").trim();
  if (!text) return null;
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words === 0) return null;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function formatReadingTimeLabel(minutes: number | null): string | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 1) return null;
  return `Approx. ${minutes} min read`;
}

export function formatArticleDate(isoString: string | null | undefined): string | null {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export type InsightsQueryInput = {
  category?: string | null;
  tag?: string | null;
  business?: BusinessDivisionKey | null;
  q?: string | null;
  page?: number | null;
};

export function buildInsightsHref(input: InsightsQueryInput = {}): string {
  const qs = new URLSearchParams();
  if (input.category) qs.set("category", input.category);
  if (input.tag) qs.set("tag", input.tag);
  if (input.business) qs.set("business", input.business);
  if (input.q && input.q.trim()) qs.set("q", input.q.trim());
  if (input.page && input.page > 1) qs.set("page", String(input.page));
  const query = qs.toString();
  return query ? `/insights?${query}` : "/insights";
}

export function articleHref(slug: string): string {
  return `/insights/${encodeURIComponent(slug)}`;
}
