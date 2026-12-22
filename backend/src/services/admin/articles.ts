import "server-only";
import type { AdminArticleListItemDto } from "@shared/cms";
import type { AdminProfileDto } from "@shared/admin";
import type { ArticleStatus, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

function mapDisplayStatus(status: ArticleStatus, scheduledAt: Date | null): AdminArticleListItemDto["status"] {
  if (status === "DRAFT" && scheduledAt) return "SCHEDULED";
  return status;
}

export async function listAdminArticles(
  params: { status?: string; search?: string },
  db: PrismaClient = getPrisma(),
): Promise<AdminArticleListItemDto[]> {
  const statusFilter =
    params.status === "SCHEDULED"
      ? { status: "DRAFT" as const, scheduledAt: { not: null } }
      : params.status && params.status !== "ALL"
        ? { status: params.status as ArticleStatus }
        : {};

  const rows = await db.article.findMany({
    where: {
      ...statusFilter,
      ...(params.search?.trim()
        ? {
            OR: [
              { title: { contains: params.search.trim() } },
              { slug: { contains: params.search.trim() } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      category: { select: { name: true } },
      author: { select: { displayName: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    contentHtml: r.contentHtml,
    status: mapDisplayStatus(r.status, r.scheduledAt),
    isFeatured: r.isFeatured,
    publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
    scheduledAt: r.scheduledAt ? r.scheduledAt.toISOString() : null,
    updatedAt: r.updatedAt.toISOString(),
    categoryName: r.category?.name ?? null,
    authorName: r.author?.displayName ?? null,
  }));
}

export async function saveAdminArticle(
  input: {
    id?: string;
    title: string;
    slug: string;
    excerpt?: string | null;
    contentHtml: string;
    status: "DRAFT" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";
    isFeatured?: boolean;
    scheduledAt?: string | null;
    categoryId?: string | null;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; id: string; slug: string } | ServiceError> {
  const title = input.title.trim().slice(0, 220);
  const slug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 190);
  if (title.length < 3 || slug.length < 3) {
    return { ok: false, status: 422, code: "INVALID_ARTICLE", message: "Title and URL slug must be at least 3 characters." };
  }

  const safeContent = input.contentHtml.replace(/<script[\s\S]*?<\/script>/gi, "").trim();
  const excerpt = (input.excerpt?.trim() || title).slice(0, 500);
  const dbStatus: ArticleStatus = input.status === "SCHEDULED" ? "DRAFT" : input.status;
  const scheduledDate =
    input.status === "SCHEDULED" && input.scheduledAt && !Number.isNaN(Date.parse(input.scheduledAt))
      ? new Date(input.scheduledAt)
      : null;
  const now = new Date();

  let articleId: string;
  if (input.id) {
    const existing = await db.article.findUnique({ where: { id: input.id } });
    if (!existing) return { ok: false, status: 404, code: "NOT_FOUND", message: "Article not found." };

    await db.$transaction(async (tx) => {
      if (existing.slug !== slug) {
        await tx.articleSlugHistory.upsert({
          where: { oldSlug: existing.slug },
          create: { articleId: existing.id, oldSlug: existing.slug },
          update: { articleId: existing.id },
        });
      }
      const lastRev = await tx.articleRevision.findFirst({
        where: { articleId: existing.id },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      await tx.articleRevision.create({
        data: {
          articleId: existing.id,
          version: (lastRev?.version ?? 0) + 1,
          isDraftRevision: existing.status === "DRAFT",
          title: existing.title,
          slug: existing.slug,
          excerpt: existing.excerpt,
          contentHtml: existing.contentHtml,
          seoTitle: existing.seoTitle,
          seoDescription: existing.seoDescription,
          editorNote: `Updated by ${actor.admin.email}`.slice(0, 240),
        },
      });
      await tx.article.update({
        where: { id: existing.id },
        data: {
          title,
          slug,
          excerpt,
          contentHtml: safeContent,
          status: dbStatus,
          isFeatured: Boolean(input.isFeatured),
          scheduledAt: scheduledDate,
          publishedAt: dbStatus === "PUBLISHED" ? (existing.publishedAt ?? now) : existing.publishedAt,
          publishedVersion: dbStatus === "PUBLISHED" ? existing.publishedVersion + 1 : existing.publishedVersion,
        },
      });
    });
    articleId = existing.id;
  } else {
    let categoryId = input.categoryId ?? null;
    if (!categoryId) {
      const cat = await db.articleCategory.findFirst({
        where: { isActive: true, isPreviewFixture: false },
        orderBy: { displayOrder: "asc" },
        select: { id: true },
      });
      if (cat) {
        categoryId = cat.id;
      } else {
        const createdCat = await db.articleCategory.create({
          data: {
            name: "Company Updates",
            slug: "company-updates",
            description: "Official RV Brothers announcements and business updates.",
          },
          select: { id: true },
        });
        categoryId = createdCat.id;
      }
    }

    const created = await db.article.create({
      data: {
        title,
        slug,
        excerpt,
        contentHtml: safeContent,
        status: dbStatus,
        isFeatured: Boolean(input.isFeatured),
        scheduledAt: scheduledDate,
        publishedAt: dbStatus === "PUBLISHED" ? now : null,
        publishedVersion: dbStatus === "PUBLISHED" ? 1 : 0,
        categoryId,
      },
    });
    articleId = created.id;
  }

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: input.id ? "ARTICLE_UPDATED" : "ARTICLE_CREATED",
      targetType: "Article",
      targetRef: slug,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { status: input.status, scheduledAt: scheduledDate?.toISOString() ?? null },
    },
    db,
  );

  return { ok: true, id: articleId, slug };
}

/**
 * Hostinger Cron-compatible scheduled article publisher.
 * Publishes DRAFT articles whose `scheduledAt` timestamp has elapsed.
 */
export async function publishDueScheduledArticles(
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ publishedCount: number }> {
  const res = await db.article.updateMany({
    where: {
      status: "DRAFT",
      scheduledAt: { not: null, lte: now },
    },
    data: {
      status: "PUBLISHED",
      publishedAt: now,
      scheduledAt: null,
    },
  });
  return { publishedCount: res.count };
}
