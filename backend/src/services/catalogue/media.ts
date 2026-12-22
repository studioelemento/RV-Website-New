import type { CatalogueMediaSource } from "@/generated/prisma/client";

export type CatalogueMedia = { source: CatalogueMediaSource; storageKey: string; alt: string };

export function resolveCatalogueMediaUrl(source: CatalogueMediaSource, storageKey: string): string | null {
  const trimmed = storageKey.trim();
  if (!trimmed || trimmed.includes("..")) return null;
  if (source === "WEBSITE_PUBLIC") {
    return /^\/(?:products|home|businesses)\/[a-z0-9][a-z0-9./_-]*$/i.test(trimmed) ? trimmed : null;
  }
  if (source === "BACKEND_MEDIA") {
    if (!/^[a-z0-9][a-z0-9._-]{2,180}$/i.test(trimmed)) return null;
    const base = process.env.MEDIA_PUBLIC_BASE_URL?.trim().replace(/\/+$/, "");
    return base ? `${base}/${trimmed}` : `/media/catalogue/${trimmed}`;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      ["rvbrothers.in", "www.rvbrothers.in"].includes(url.hostname) && url.pathname.startsWith("/wp-content/uploads/")
      ? url.href : null;
  } catch {
    return null;
  }
}

export function catalogueMedia(image: CatalogueMedia | null | undefined) {
  if (!image) return null;
  const url = resolveCatalogueMediaUrl(image.source, image.storageKey);
  return url ? { url, alt: image.alt } : null;
}
