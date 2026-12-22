import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { sanitizeArticleRichTextHtml } from "@shared/article-rich-text";
import { getPrisma } from "../src/db/client";

async function cleanArticleFixtures() {
  const db = getPrisma();
  const fixtureArticles = await db.article.findMany({
    where: { isPreviewFixture: true },
    select: { id: true },
  });
  const articleIds = fixtureArticles.map((a) => a.id);

  if (articleIds.length > 0) {
    await db.articleSlugHistory.deleteMany({ where: { articleId: { in: articleIds } } });
    await db.articleRevision.deleteMany({ where: { articleId: { in: articleIds } } });
    await db.articleProductAssociation.deleteMany({ where: { articleId: { in: articleIds } } });
    await db.articleTagAssignment.deleteMany({ where: { articleId: { in: articleIds } } });
    await db.article.deleteMany({ where: { id: { in: articleIds } } });
  }

  await db.articleMedia.deleteMany({ where: { isPreviewFixture: true } });
  await db.articleAuthor.deleteMany({ where: { isPreviewFixture: true } });
  await db.articleTag.deleteMany({ where: { isPreviewFixture: true } });
  await db.articleCategory.deleteMany({ where: { isPreviewFixture: true } });
}

async function seedArticleFixtures() {
  await cleanArticleFixtures();
  const db = getPrisma();
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000);
  const daysAhead = (d: number) => new Date(now.getTime() + d * 86400_000);

  const catCompany = await db.articleCategory.create({
    data: {
      name: "Company Updates",
      slug: "preview-company-updates",
      description: "Illustrative corporate milestones and consortium announcements.",
      displayOrder: 1,
      isActive: true,
      isPreviewFixture: true,
    },
  });
  const catIndustrial = await db.articleCategory.create({
    data: {
      name: "Industrial Insights",
      slug: "preview-industrial-insights",
      description: "Technical sourcing guides for fasteners and bearings.",
      displayOrder: 2,
      isActive: true,
      isPreviewFixture: true,
    },
  });
  const catEducation = await db.articleCategory.create({
    data: {
      name: "Education and Learning",
      slug: "preview-education-learning",
      description: "Play-based learning and educational toy perspectives.",
      displayOrder: 3,
      isActive: true,
      isPreviewFixture: true,
    },
  });
  const catWellness = await db.articleCategory.create({
    data: {
      name: "Health and Wellness",
      slug: "preview-health-wellness",
      description: "Everyday nutrition and botanical awareness.",
      displayOrder: 4,
      isActive: true,
      isPreviewFixture: true,
    },
  });
  await db.articleCategory.create({
    data: {
      name: "Inactive Test Category",
      slug: "preview-inactive-category",
      displayOrder: 99,
      isActive: false,
      isPreviewFixture: true,
    },
  });

  const author = await db.articleAuthor.create({
    data: {
      displayName: "RV Brothers Business Consortium",
      slug: "preview-rv-brothers-consortium",
      designation: "Corporate Editorial Team",
      bio: "Official company-level attribution for development fixture verification.",
      isCompanyAttribution: true,
      isActive: true,
      isPreviewFixture: true,
    },
  });

  const mediaCover = await db.articleMedia.create({
    data: {
      source: "WEBSITE_PUBLIC",
      storageKey: "/insights/insights-cover.webp",
      alt: "RV Brothers editorial knowledge hub illustration",
      caption: "Development fixture cover asset",
      isPreviewFixture: true,
    },
  });
  const mediaGinger = await db.articleMedia.create({
    data: {
      source: "WEBSITE_PUBLIC",
      storageKey: "/home/ginger.webp",
      alt: "Fresh ginger and lemon ingredients",
      isPreviewFixture: true,
    },
  });
  const mediaAntioxidants = await db.articleMedia.create({
    data: {
      source: "WEBSITE_PUBLIC",
      storageKey: "/home/antioxidants.webp",
      alt: "Illustration of vegetables, herbs and tea",
      isPreviewFixture: true,
    },
  });

  const tagCorporate = await db.articleTag.create({ data: { name: "Corporate", slug: "preview-corporate", isPreviewFixture: true } });
  const tagFasteners = await db.articleTag.create({ data: { name: "Fasteners", slug: "preview-fasteners", isPreviewFixture: true } });
  const tagToys = await db.articleTag.create({ data: { name: "Learning", slug: "preview-learning", isPreviewFixture: true } });
  const tagWellness = await db.articleTag.create({ data: { name: "Wellness", slug: "preview-wellness", isPreviewFixture: true } });

  const genuineProducts = await db.product.findMany({
    where: { slug: { in: ["greenbae-nutri-mix", "micae-ginger-can"] }, publication: "PUBLISHED", visibility: "VISIBLE" },
    select: { id: true, slug: true },
  });

  // 1. Published Featured + Homepage #1
  const a1 = await db.article.create({
    data: {
      sourceKey: "fixture:consortium-overview",
      title: "Building Multi-Division Supply Reliability Across Kerala & India (Preview Fixture)",
      slug: "preview-article-consortium-overview",
      excerpt: "An illustrative overview of how RV Brothers coordinates industrial supply, educational toys, and FMCG essentials.",
      contentHtml: sanitizeArticleRichTextHtml(`
        <h2>Multi-Division Operations</h2>
        <p>This <strong>illustrative development fixture</strong> demonstrates structured editorial blocks including headings, tables, blockquotes, and dividers.</p>
        <blockquote>Consistent quality documentation supports long-term B2B and consumer trust.</blockquote>
        <ul><li>Industrial Fasteners &amp; Bearings</li><li>Educational Toys</li><li>FMCG &amp; Health Essentials</li></ul>
        <hr />
        <table><thead><tr><th>Division</th><th>Channel</th></tr></thead><tbody><tr><td>Industrial</td><td>Enquiry-led</td></tr><tr><td>FMCG</td><td>eCommerce &amp; Retail</td></tr></tbody></table>
      `),
      status: "PUBLISHED",
      publishedAt: daysAgo(1),
      isFeatured: true,
      showOnHomepage: true,
      homepagePriority: 1,
      isPreviewFixture: true,
      categoryId: catCompany.id,
      authorId: author.id,
      featuredMediaId: mediaCover.id,
      featuredImageAlt: "RV Brothers editorial knowledge hub illustration",
      publishedVersion: 1,
      tags: { create: [{ tagId: tagCorporate.id }] },
    },
  });

  await db.articleRevision.create({
    data: {
      articleId: a1.id,
      version: 1,
      isDraftRevision: false,
      title: a1.title,
      slug: a1.slug,
      excerpt: a1.excerpt,
      contentHtml: a1.contentHtml,
      editorNote: "Initial fixture publication",
    },
  });

  // 2. Published Featured + Homepage #2 + Industrial + Slug History redirect
  await db.article.create({
    data: {
      sourceKey: "fixture:grade-304-fasteners",
      title: "Grade 304 Stainless Steel Fasteners: Corrosion Basics (Preview Fixture)",
      slug: "preview-article-grade-304-fasteners",
      excerpt: "Illustrative technical overview covering Austenitic 304 stainless steel fasteners for commercial applications.",
      contentHtml: sanitizeArticleRichTextHtml(`
        <h2>Material Selection Fundamentals</h2>
        <p>Austenitic 304 stainless steel balances corrosion resistance and mechanical formability across indoor and mild outdoor installations.</p>
        <p>External reference: <a href="https://rvbrothers.in/businesses/">RV Brothers Businesses</a>.</p>
      `),
      status: "PUBLISHED",
      publishedAt: daysAgo(3),
      isFeatured: true,
      showOnHomepage: true,
      homepagePriority: 2,
      isPreviewFixture: true,
      businessDivision: "INDUSTRIAL_FASTENERS_BEARINGS",
      categoryId: catIndustrial.id,
      authorId: author.id,
      publishedVersion: 1,
      tags: { create: [{ tagId: tagFasteners.id }, { tagId: tagCorporate.id }] },
      slugHistory: { create: [{ oldSlug: "legacy-grade-304-fasteners-guide" }] },
    },
  });

  // 3. Published Homepage #3 + Educational Toys
  await db.article.create({
    data: {
      sourceKey: "fixture:stem-learning-play",
      title: "Hands-On Tactile Learning Through Made-in-India Educational Toys (Preview Fixture)",
      slug: "preview-article-stem-learning-play",
      excerpt: "Illustrative educational article highlighting creativity, spatial reasoning, and screen-free play.",
      contentHtml: sanitizeArticleRichTextHtml(`
        <h2>Learning Through Structured Play</h2>
        <p>Tactile construction sets encourage early spatial awareness, problem solving, and collaborative classroom engagement.</p>
      `),
      status: "PUBLISHED",
      publishedAt: daysAgo(5),
      isFeatured: false,
      showOnHomepage: true,
      homepagePriority: 3,
      isPreviewFixture: true,
      businessDivision: "EDUCATIONAL_TOYS",
      categoryId: catEducation.id,
      authorId: author.id,
      featuredMediaId: mediaAntioxidants.id,
      featuredImageAlt: "Illustrative editorial artwork",
      publishedVersion: 1,
      tags: { create: [{ tagId: tagToys.id }] },
    },
  });

  // 4. Published FMCG + Related Genuine Products (purchaseEnabled=false preserved)
  await db.article.create({
    data: {
      sourceKey: "fixture:ginger-wellness-guide",
      title: "Everyday Botanicals & Culinary Ginger Awareness (Preview Fixture)",
      slug: "preview-article-ginger-wellness-guide",
      excerpt: "Illustrative FMCG wellness note linking everyday culinary ingredients with verified product awareness.",
      contentHtml: sanitizeArticleRichTextHtml(`
        <h2>Culinary Ginger &amp; Everyday Nutrition</h2>
        <p>Ginger, citrus, and balanced herbal formulations remain staple pantry ingredients across Indian households.</p>
        <figure><img src="/home/ginger.webp" alt="Fresh ginger and lemon slices" /><figcaption>Illustrative culinary ginger image.</figcaption></figure>
      `),
      status: "PUBLISHED",
      publishedAt: daysAgo(7),
      isFeatured: false,
      showOnHomepage: false,
      homepagePriority: 0,
      isPreviewFixture: true,
      businessDivision: "FMCG_HEALTH_ESSENTIALS",
      categoryId: catWellness.id,
      authorId: author.id,
      featuredMediaId: mediaGinger.id,
      featuredImageAlt: "Fresh ginger and lemon ingredients",
      publishedVersion: 1,
      tags: { create: [{ tagId: tagWellness.id }] },
      relatedProducts: genuineProducts.length
        ? { create: genuineProducts.map((p, idx) => ({ productId: p.id, position: idx })) }
        : undefined,
    },
  });

  // 5. DRAFT (must remain excluded from public APIs)
  await db.article.create({
    data: {
      sourceKey: "fixture:draft-internal",
      title: "Internal Draft Article (Must Not Leak Publicly)",
      slug: "preview-article-draft-internal",
      excerpt: "Draft excerpt that must never appear on public endpoints.",
      contentHtml: sanitizeArticleRichTextHtml("<p>Unpublished internal draft content.</p>"),
      status: "DRAFT",
      isFeatured: true,
      showOnHomepage: true,
      isPreviewFixture: true,
      categoryId: catCompany.id,
      authorId: author.id,
    },
  });

  // 6. ARCHIVED (must remain excluded from public APIs)
  await db.article.create({
    data: {
      sourceKey: "fixture:archived-notice",
      title: "Archived Notice Article (Must Not Leak Publicly)",
      slug: "preview-article-archived-notice",
      excerpt: "Archived excerpt that must never appear on public endpoints.",
      contentHtml: sanitizeArticleRichTextHtml("<p>Archived editorial notice.</p>"),
      status: "ARCHIVED",
      publishedAt: daysAgo(30),
      isPreviewFixture: true,
      categoryId: catCompany.id,
      authorId: author.id,
    },
  });

  // 7. FUTURE SCHEDULED (must remain excluded until scheduledAt passes)
  await db.article.create({
    data: {
      sourceKey: "fixture:future-scheduled",
      title: "Future Scheduled Article (Must Not Appear Prematurely)",
      slug: "preview-article-future-scheduled",
      excerpt: "Scheduled excerpt for future publication verification.",
      contentHtml: sanitizeArticleRichTextHtml("<p>Future scheduled article content.</p>"),
      status: "PUBLISHED",
      scheduledAt: daysAhead(7),
      publishedAt: daysAhead(7),
      isFeatured: true,
      showOnHomepage: true,
      isPreviewFixture: true,
      categoryId: catCompany.id,
      authorId: author.id,
    },
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("article-preview-fixture is strictly blocked when NODE_ENV=production.");
  }
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  const allowedDb = process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase6d_verify"
    ? "rvbrothers_phase6d_verify"
    : "rvbrothers";
  assert(
    url.protocol === "mysql:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === `/${allowedDb}`,
    `article-preview-fixture only runs against local ${allowedDb} MySQL.`,
  );

  const action = (process.argv[2] ?? "").toLowerCase();
  if (action !== "seed" && action !== "clean") {
    throw new Error("Usage: npm run article:preview-fixture -- <seed|clean>");
  }

  const db = getPrisma();
  try {
    if (action === "seed") {
      await seedArticleFixtures();
      console.log("Seeded isolated Phase 6A article fixtures (4 eligible published, 1 draft, 1 archived, 1 future-scheduled).");
    } else {
      await cleanArticleFixtures();
      console.log("Cleaned isolated Phase 6A article fixtures cleanly.");
    }
  } finally {
    await db.$disconnect();
  }
}

void main();
