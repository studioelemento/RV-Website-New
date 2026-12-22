export type CmsPageSlug =
  | "home"
  | "about"
  | "businesses"
  | "business-industrial"
  | "business-toys"
  | "business-fmcg";

export const CMS_PAGE_SLUGS: readonly CmsPageSlug[] = [
  "home",
  "about",
  "businesses",
  "business-industrial",
  "business-toys",
  "business-fmcg",
] as const;

export type CmsSectionDto = {
  id: string;
  sectionKey: string;
  label: string;
  displayOrder: number;
  isVisible: boolean;
  draftJson: Record<string, unknown>;
  publishedJson: Record<string, unknown> | null;
  updatedByEmail: string | null;
  updatedAt: string;
};

export type CmsPageVersionDto = {
  id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  note: string | null;
  createdByEmail: string | null;
  publishedAt: string | null;
  createdAt: string;
};

export type CmsPageAdminDto = {
  id: string;
  slug: CmsPageSlug;
  title: string;
  draftVersion: number;
  publishedVersion: number;
  updatedAt: string;
  updatedByEmail: string | null;
  sections: CmsSectionDto[];
  versions: CmsPageVersionDto[];
};

export type CmsPageSummaryDto = {
  id: string;
  slug: CmsPageSlug;
  title: string;
  draftVersion: number;
  publishedVersion: number;
  sectionCount: number;
  updatedAt: string;
  updatedByEmail: string | null;
};

export type PublicCmsPageDto = {
  slug: CmsPageSlug;
  title: string;
  publishedVersion: number;
  sections: {
    sectionKey: string;
    displayOrder: number;
    isVisible: boolean;
    data: Record<string, unknown>;
  }[];
};

export type MediaLibraryAssetDto = {
  id: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  altText: string | null;
  caption: string | null;
  scope: "CATALOGUE" | "WEBSITE";
  archivedAt: string | null;
  usageCount: number;
  url: string;
  createdAt: string;
};

export type AdminArticleListItemDto = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  status: "DRAFT" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";
  isFeatured: boolean;
  publishedAt: string | null;
  scheduledAt: string | null;
  updatedAt: string;
  categoryName: string | null;
  authorName: string | null;
};

export type AdminPolicyListItemDto = {
  id: string;
  slug: string;
  type: string;
  title: string;
  publishedVersionNumber: number | null;
  draftVersionNumber: number | null;
  versions: {
    id: string;
    versionNumber: number;
    versionCode: string;
    status: string;
    title: string;
    summary: string;
    contentHtml: string;
    effectiveAt: string | null;
    isCompleteLegalText: boolean;
    publishedAt: string | null;
    updatedAt: string;
  }[];
};

export type AdminEnquiryListItemDto = {
  id: string;
  reference: string;
  fullName: string;
  organisation: string | null;
  email: string;
  mobile: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  legalHold: boolean;
  anonymizedAt: string | null;
  sourcePage: string | null;
  createdAt: string;
  updatedAt: string;
  notes: { id: string; content: string; createdAt: string }[];
  history: { id: string; previousStatus: string | null; status: string; changedAt: string }[];
};

/**
 * Safe CMS URL check: permits same-site relative paths (`/path`) and `https://` URLs.
 * Blocks `javascript:`, `data:`, `vbscript:`, and `http://` external links.
 */
export function isSafeCmsUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizeCmsPlainText(raw: unknown, maxLen = 4000): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Spreadsheet formula-injection guard (OWASP CSV injection prevention).
 */
export function csvSafeCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const needsPrefix = /^[=+\-@\t\r]/.test(raw);
  const neutralized = needsPrefix ? `'${raw}` : raw;
  return `"${neutralized.replaceAll('"', '""')}"`;
}
