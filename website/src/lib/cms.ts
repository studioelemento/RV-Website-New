import "server-only";
import { cache } from "react";
import type { CmsPageSlug, PublicCmsPageDto } from "@shared/cms";

function backendBaseUrl(): string {
  return process.env.API_BASE_URL?.trim() || "http://127.0.0.1:3001";
}

export type CmsFetchResult =
  | { status: "published"; page: PublicCmsPageDto }
  | { status: "not_seeded" }
  | { status: "unavailable"; reason: "network" | "http_error" | "invalid_payload" };

function isValidPublicCmsPage(value: unknown): value is PublicCmsPageDto {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<PublicCmsPageDto>;
  return (
    typeof v.slug === "string" &&
    typeof v.title === "string" &&
    typeof v.publishedVersion === "number" &&
    v.publishedVersion > 0 &&
    Array.isArray(v.sections)
  );
}

/**
 * Dynamic published-only CMS reader for public website pages.
 * Always uses `cache: "no-store"` so published CMS edits go live immediately without
 * rebuilding or restarting the Next.js website.
 *
 * Fallback contract:
 * - `published`: valid CMS data wins unconditionally; hidden sections (`isVisible: false`)
 *   stay hidden and are NEVER silently restored from static fallback data.
 * - `not_seeded`: backend returned 404 (initial CMS content has not been seeded yet).
 * - `unavailable`: network error, 5xx/4xx error, or malformed response payload.
 */
export const getPublishedCmsPage = cache(async (slug: CmsPageSlug): Promise<CmsFetchResult> => {
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/cms/${encodeURIComponent(slug)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { status: "not_seeded" };
    if (!res.ok) return { status: "unavailable", reason: "http_error" };
    const json = (await res.json().catch(() => null)) as { ok?: boolean; page?: unknown } | null;
    if (!json || json.ok !== true || !isValidPublicCmsPage(json.page)) {
      return { status: "unavailable", reason: "invalid_payload" };
    }
    return { status: "published", page: json.page };
  } catch {
    return { status: "unavailable", reason: "network" };
  }
});

export async function getPreviewCmsPage(token: string): Promise<PublicCmsPageDto | null> {
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/cms/preview/${encodeURIComponent(token)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => null)) as { ok?: boolean; page?: unknown } | null;
    return json?.ok === true && isValidPublicCmsPage(json.page) ? json.page : null;
  } catch {
    return null;
  }
}

/**
 * Resolves a single CMS section while strictly honouring intentional `isVisible: false`.
 * Static fallback data is NEVER used to override valid published values or resurrect
 * hidden sections.
 */
export function resolveCmsSection<T extends Record<string, unknown>>(
  result: CmsFetchResult,
  sectionKey: string,
  fallback: T,
): { visible: boolean; data: T } {
  if (result.status !== "published") {
    return { visible: true, data: fallback };
  }
  const found = result.page.sections.find((s) => s.sectionKey === sectionKey);
  if (!found) {
    return { visible: true, data: fallback };
  }
  if (!found.isVisible) {
    return { visible: false, data: fallback };
  }
  return {
    visible: true,
    data: { ...fallback, ...(found.data as Partial<T>) },
  };
}

/**
 * Returns section keys in the published CMS `displayOrder`, appending any default
 * keys absent from an older seed snapshot in their original relative order.
 */
export function orderedCmsSectionKeys(
  result: CmsFetchResult,
  defaultOrder: readonly string[],
): string[] {
  if (result.status !== "published") {
    return [...defaultOrder];
  }
  const ordered = [...result.page.sections]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((s) => s.sectionKey)
    .filter((key) => defaultOrder.includes(key));
  for (const key of defaultOrder) {
    if (!ordered.includes(key)) ordered.push(key);
  }
  return ordered;
}

export function cmsImageUnoptimized(src: string): boolean {
  return src.startsWith("/media/") || src.startsWith("https:") || src.startsWith("http:");
}

export function safeCmsHref(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? trimmed : fallback;
  } catch {
    return fallback;
  }
}
