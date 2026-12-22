import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { sanitizeArticleRichTextHtml } from "@shared/article-rich-text";
import { normalizeArticleSlug, type BusinessDivisionKey } from "@shared/articles";
import { getPrisma } from "../src/db/client";

type LegacyArticleRecord = {
  sourceKey: string;
  legacyUrl?: string;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  categoryName: string;
  categorySlug: string;
  authorName?: string;
  authorSlug?: string;
  publishedAt?: string | null;
  businessDivision?: BusinessDivisionKey | null;
  featuredImagePath?: string | null;
  featuredImageAlt?: string | null;
};

async function main() {
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  const allowedDb = process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase6d_verify"
    || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase7d_verify"
    || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase8b_verify"
  || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase9b_verify"
    ? process.env.CATALOGUE_VERIFY_ISOLATED_DB
    : "rvbrothers";
  if (url.protocol !== "mysql:" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== `/${allowedDb}`) {
    throw new Error(`Article importer requires the local ${allowedDb} database.`);
  }

  const sourcePath = process.argv[2]
    ? path.resolve(process.cwd(), process.argv[2])
    : path.join(process.cwd(), "scripts", "article-data.json");

  if (!existsSync(sourcePath)) {
    console.log("No verified legacy article source file supplied; skipping import without inventing placeholder articles.");
    return;
  }

  const rows = JSON.parse(readFileSync(sourcePath, "utf8")) as LegacyArticleRecord[];
  const db = getPrisma();
  let createdCount = 0;
  let skippedCount = 0;
  const warnings: string[] = [];

  try {
    for (const row of rows) {
      if (!row.sourceKey || !row.title?.trim() || !row.excerpt?.trim() || !row.contentHtml?.trim()) {
        warnings.push(`Skipped incomplete record: ${row.sourceKey || "(missing sourceKey)"}`);
        skippedCount += 1;
        continue;
      }
      const existing = await db.article.findUnique({ where: { sourceKey: row.sourceKey } });
      if (existing) {
        // Preserve existing administrative edits cleanly on repeated runs
        skippedCount += 1;
        continue;
      }

      const catSlug = normalizeArticleSlug(row.categorySlug || row.categoryName);
      const category = await db.articleCategory.upsert({
        where: { slug: catSlug },
        update: {},
        create: { name: row.categoryName.trim(), slug: catSlug, isActive: true, isPreviewFixture: false },
      });

      let authorId: string | null = null;
      if (row.authorName?.trim()) {
        const aSlug = normalizeArticleSlug(row.authorSlug || row.authorName);
        const author = await db.articleAuthor.upsert({
          where: { slug: aSlug },
          update: {},
          create: { displayName: row.authorName.trim(), slug: aSlug, isCompanyAttribution: aSlug === "rv-brothers-business-consortium" },
        });
        authorId = author.id;
      }

      let featuredMediaId: string | null = null;
      if (row.featuredImagePath && row.featuredImageAlt) {
        const media = await db.articleMedia.create({
          data: {
            source: row.featuredImagePath.startsWith("https://") ? "LEGACY_HTTPS" : "WEBSITE_PUBLIC",
            storageKey: row.featuredImagePath,
            alt: row.featuredImageAlt.trim(),
            isPreviewFixture: false,
          },
        });
        featuredMediaId = media.id;
      } else {
        warnings.push(`Missing featured image or alt text on ${row.sourceKey}`);
      }

      const sanitized = sanitizeArticleRichTextHtml(row.contentHtml);
      const parsedDate = row.publishedAt ? new Date(row.publishedAt) : null;
      const validPubDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
      if (!validPubDate) {
        warnings.push(`Missing publication timestamp on ${row.sourceKey}; importing as DRAFT for owner review.`);
      }

      await db.article.create({
        data: {
          sourceKey: row.sourceKey,
          legacyUrl: row.legacyUrl ?? null,
          title: row.title.trim(),
          slug: normalizeArticleSlug(row.slug || row.title),
          excerpt: row.excerpt.trim(),
          contentHtml: sanitized,
          status: validPubDate ? "PUBLISHED" : "DRAFT",
          publishedAt: validPubDate,
          categoryId: category.id,
          authorId,
          featuredMediaId,
          featuredImageAlt: row.featuredImageAlt?.trim() ?? null,
          businessDivision: row.businessDivision ?? null,
          isPreviewFixture: false,
          publishedVersion: validPubDate ? 1 : 0,
        },
      });
      createdCount += 1;
    }

    console.log(JSON.stringify({ createdCount, skippedCount, warnings }, null, 2));
  } finally {
    await db.$disconnect();
  }
}

void main();
