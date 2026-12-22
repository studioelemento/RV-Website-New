export function resolveAdminAssetPreviewUrl(urlOrStorageKey: string | null | undefined): string | null {
  if (!urlOrStorageKey) return null;
  const trimmed = urlOrStorageKey.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/products/") || trimmed.startsWith("/home/") || trimmed.startsWith("/businesses/")) {
    return `/api/catalogue/public-image?path=${encodeURIComponent(trimmed)}`;
  }
  if (trimmed.startsWith("/media/catalogue/")) {
    return trimmed;
  }
  return trimmed;
}

export function resolveWebsitePublicBaseUrl(): string {
  return (process.env.WEBSITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}
