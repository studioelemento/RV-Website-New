import type { MetadataRoute } from "next";
import type { PublicPolicyDocument } from "@shared/policies";
import { apiGetResult } from "@/lib/api";
import { getArticlesList, insightsFunctionalityEnabled } from "@/lib/articles";
import { getCatalogue } from "@/lib/catalogue";
import { getCanonicalOrigin } from "@/lib/seo";
import { getPublicWebsiteConfig } from "@/lib/website-config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cfg = await getPublicWebsiteConfig();
  const origin = getCanonicalOrigin(cfg.seo.canonicalOrigin);
  const seoByPath = new Map(cfg.seo.pages.map((p) => [p.routePath, p]));

  const coreRoutes: { path: string; freq: MetadataRoute.Sitemap[number]["changeFrequency"]; priority: number }[] = [
    { path: "/", freq: "weekly", priority: 1.0 },
    { path: "/about", freq: "monthly", priority: 0.8 },
    { path: "/businesses", freq: "monthly", priority: 0.8 },
    { path: "/businesses/industrial-fasteners-bearings", freq: "monthly", priority: 0.8 },
    { path: "/businesses/educational-toys", freq: "monthly", priority: 0.8 },
    { path: "/businesses/fmcg-health-essentials", freq: "weekly", priority: 0.85 },
    { path: "/contact", freq: "monthly", priority: 0.7 },
  ];

  const entries: MetadataRoute.Sitemap = [];
  for (const r of coreRoutes) {
    if (seoByPath.get(r.path)?.noIndex) continue;
    entries.push({ url: `${origin}${r.path}`, changeFrequency: r.freq, priority: r.priority });
  }

  // Published, visible, non-fixture products
  const catalogue = await getCatalogue();
  if (catalogue.available) {
    for (const product of catalogue.products) {
      if (product.slug.startsWith("preview-fixture-")) continue;
      entries.push({
        url: `${origin}/shop/${encodeURIComponent(product.slug)}`,
        changeFrequency: "weekly",
        priority: 0.85,
      });
    }
  }

  // Published, non-fixture Insights listing & articles
  if (insightsFunctionalityEnabled() && !seoByPath.get("/insights")?.noIndex) {
    entries.push({ url: `${origin}/insights`, changeFrequency: "weekly", priority: 0.8 });
    const firstPage = await getArticlesList({ page: 1, limit: 24 });
    if (firstPage.status === "ok") {
      for (const article of firstPage.data.items) {
        if (article.isPreviewFixture) continue;
        entries.push({
          url: `${origin}/insights/${encodeURIComponent(article.slug)}`,
          lastModified: article.updatedAt ? new Date(article.updatedAt) : undefined,
          changeFrequency: "monthly",
          priority: 0.75,
        });
      }
    }
  }

  // Published, legally complete policies only (never incomplete drafts or noIndex policies)
  const policiesRes = await apiGetResult("/api/v1/policies");
  if (policiesRes.ok) {
    const payload = policiesRes.data as { ok?: boolean; data?: { items?: PublicPolicyDocument[] } };
    const items = payload?.ok === true && Array.isArray(payload.data?.items) ? payload.data.items : [];
    for (const policy of items) {
      if (policy.status !== "PUBLISHED" || !policy.isCompleteLegalText || policy.isPreviewDraft) continue;
      const pPath = `/${encodeURIComponent(policy.slug)}`;
      if (seoByPath.get(pPath)?.noIndex) continue;
      entries.push({
        url: `${origin}${pPath}`,
        lastModified: policy.publishedAt ? new Date(policy.publishedAt) : undefined,
        changeFrequency: "yearly",
        priority: 0.4,
      });
    }
  }

  return entries;
}
