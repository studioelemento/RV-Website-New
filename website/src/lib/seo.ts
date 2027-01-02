import { publicSiteEnabled } from "@shared/production-features";

const DEFAULT_PRODUCTION_ORIGIN = "https://rvbrothers.in";

export function pageRobots(noIndex?: boolean) {
  const index = !noIndex && isSitePubliclyIndexable();
  return { index, follow: index };
}

export function getCanonicalOrigin(configuredOrigin?: string | null): string {
  const candidates = [configuredOrigin, process.env.WEBSITE_URL, process.env.NEXT_PUBLIC_SITE_URL];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (
        process.env.NODE_ENV === "production"
        && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
      ) {
        continue;
      }
      return parsed.origin;
    } catch {
      // Ignore malformed URL candidates.
    }
  }
  return DEFAULT_PRODUCTION_ORIGIN;
}

/**
 * Guarantees development, preview, AND staging deployments (even when built with
 * NODE_ENV=production) cannot accidentally become publicly indexable.
 */
export function isSitePubliclyIndexable(): boolean {
  if (process.env.NODE_ENV !== "production") return false;
  if (!publicSiteEnabled()) return false;
  if (process.env.ALLOW_SEARCH_INDEXING === "false") return false;

  const envUrl = process.env.WEBSITE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim() || DEFAULT_PRODUCTION_ORIGIN;
  try {
    const url = new URL(envUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return !(
      host.endsWith(".hostingersite.com") ||
      host === "127.0.0.1" ||
      host.startsWith("staging.") ||
      host.startsWith("dev.") ||
      host.startsWith("preview.") ||
      host.includes(".staging.") ||
      host.includes("localhost")
    );
  } catch {
    return false;
  }
}
