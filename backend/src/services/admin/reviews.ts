import "server-only";
import type { AdminProfileDto } from "@shared/admin";
import {
  adminReviewLimits,
  OFFICIAL_REVIEW_REPLY_AUTHOR,
  resolveModerationTargetStatus,
  sanitizeModerationReason,
  validateOfficialReplyBody,
  type AdminReviewDetailDto,
  type AdminReviewListItemDto,
  type AdminReviewListResponseDto,
  type AdminReviewModerationAction,
  type AdminReviewSortKey,
  type AdminReviewStatsDto,
  type AdminReviewStatus,
} from "@shared/admin-reviews";
import { getPrisma } from "@/db/client";
import type { CatalogueReviewStatus, Prisma, PrismaClient } from "@/generated/prisma/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { resolveCatalogueMediaUrl } from "@/services/catalogue/media";

type ActorContext = {
  admin: AdminProfileDto;
  correlationId: string;
};

type ServiceFailure = {
  ok: false;
  status: number;
  code: string;
  message: string;
};

const PREVIEW_BRAND_SLUG = "preview-fixture-catalogue";

function productScopeWhere(includeFixtures: boolean): Prisma.ProductWhereInput {
  if (includeFixtures) return {};
  return {
    brand: { slug: { not: PREVIEW_BRAND_SLUG } },
    slug: { not: { startsWith: "preview-fixture-" } },
  };
}

function makeExcerpt(body: string, maxLen = 140): string {
  const compact = body.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLen) return compact;
  return `${compact.slice(0, maxLen - 1).trimEnd()}…`;
}

async function resolveVerifiedPurchaseMap(
  reviews: readonly { id: string; productId: string; email: string | null }[],
  db: PrismaClient | Prisma.TransactionClient,
): Promise<Map<string, { orderReference: string; paidAt: Date | null }>> {
  const result = new Map<string, { orderReference: string; paidAt: Date | null }>();
  const candidates = reviews.filter((r) => Boolean(r.email?.trim()));
  if (candidates.length === 0) return result;

  const emails = Array.from(new Set(candidates.map((r) => r.email!.trim().toLowerCase())));
  const productIds = Array.from(new Set(candidates.map((r) => r.productId)));

  const orders = await db.order.findMany({
    where: {
      isPreviewFixtureOrder: false,
      paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] },
      customerEmail: { in: emails },
      items: { some: { variant: { productId: { in: productIds } } } },
    },
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    select: {
      orderReference: true,
      customerEmail: true,
      paidAt: true,
      items: {
        select: {
          variant: { select: { productId: true } },
        },
      },
    },
  });

  for (const rev of candidates) {
    const email = rev.email!.trim().toLowerCase();
    const matched = orders.find(
      (o) =>
        o.customerEmail.trim().toLowerCase() === email
        && o.items.some((item) => item.variant.productId === rev.productId),
    );
    if (matched) {
      result.set(rev.id, { orderReference: matched.orderReference, paidAt: matched.paidAt });
    }
  }

  return result;
}

export async function listAdminReviews(
  filters: {
    search?: string;
    status?: string;
    productId?: string;
    rating?: number | null;
    source?: string;
    fromDate?: string;
    toDate?: string;
    sort?: string;
    includeFixtures?: boolean;
    page?: number;
    limit?: number;
  } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminReviewListResponseDto> {
  const includeFixtures = filters.includeFixtures === true && process.env.NODE_ENV !== "production";
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(50, Math.max(1, filters.limit ?? 15));
  const prodScope = productScopeWhere(includeFixtures);

  const q = filters.search?.trim().replace(/[\\%_]/g, "\\$&");
  const validStatuses = new Set<CatalogueReviewStatus>(["PENDING", "APPROVED", "REJECTED", "HIDDEN", "SPAM"]);
  const statusFilter =
    filters.status && validStatuses.has(filters.status as CatalogueReviewStatus)
      ? (filters.status as CatalogueReviewStatus)
      : undefined;

  const sourceFilter =
    filters.source === "WEBSITE" || filters.source === "WOOCOMMERCE" ? filters.source : undefined;

  const ratingFilter =
    filters.rating && Number.isInteger(filters.rating) && filters.rating >= 1 && filters.rating <= 5
      ? filters.rating
      : undefined;

  let createdRange: Prisma.DateTimeFilter | undefined;
  const fromDt = filters.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(filters.fromDate)
    ? new Date(`${filters.fromDate}T00:00:00.000Z`)
    : null;
  const toDt = filters.toDate && /^\d{4}-\d{2}-\d{2}$/.test(filters.toDate)
    ? new Date(`${filters.toDate}T23:59:59.999Z`)
    : null;
  if (fromDt || toDt) {
    createdRange = {
      ...(fromDt && !Number.isNaN(fromDt.getTime()) ? { gte: fromDt } : {}),
      ...(toDt && !Number.isNaN(toDt.getTime()) ? { lte: toDt } : {}),
    };
  }

  const where: Prisma.ProductReviewWhereInput = {
    product: prodScope,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(filters.productId ? { productId: filters.productId } : {}),
    ...(ratingFilter ? { rating: ratingFilter } : {}),
    ...(sourceFilter ? { source: sourceFilter } : {}),
    ...(createdRange ? { createdAt: createdRange } : {}),
    ...(q
      ? {
          OR: [
            { displayName: { contains: q } },
            { title: { contains: q } },
            { body: { contains: q } },
            { product: { name: { contains: q } } },
          ],
        }
      : {}),
  };

  const sort = (filters.sort as AdminReviewSortKey) || "newest";
  const orderBy: Prisma.ProductReviewOrderByWithRelationInput[] =
    sort === "oldest"
      ? [{ createdAt: "asc" }, { id: "asc" }]
      : sort === "rating_desc"
        ? [{ rating: "desc" }, { createdAt: "desc" }]
        : sort === "rating_asc"
          ? [{ rating: "asc" }, { createdAt: "desc" }]
          : [{ createdAt: "desc" }, { id: "desc" }];

  const [rows, total, groupedStats, products] = await Promise.all([
    db.productReview.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        productId: true,
        displayName: true,
        email: true,
        rating: true,
        title: true,
        body: true,
        status: true,
        source: true,
        originalPublishedAt: true,
        approvedAt: true,
        createdAt: true,
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            publication: true,
            images: {
              orderBy: { position: "asc" },
              take: 1,
              select: { source: true, storageKey: true },
            },
          },
        },
        replies: {
          orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
          take: 1,
          select: { id: true, visible: true },
        },
      },
    }),
    db.productReview.count({ where }),
    db.productReview.groupBy({
      by: ["status"],
      where: { product: prodScope },
      _count: { _all: true },
    }),
    db.product.findMany({
      where: prodScope,
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, slug: true },
    }),
  ]);

  const stats: AdminReviewStatsDto = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    hidden: 0,
    spam: 0,
  };
  for (const row of groupedStats) {
    const count = row._count._all;
    stats.total += count;
    if (row.status === "PENDING") stats.pending = count;
    else if (row.status === "APPROVED") stats.approved = count;
    else if (row.status === "REJECTED") stats.rejected = count;
    else if (row.status === "HIDDEN") stats.hidden = count;
    else if (row.status === "SPAM") stats.spam = count;
  }

  const verifiedMap = await resolveVerifiedPurchaseMap(rows, db);

  const items: AdminReviewListItemDto[] = rows.map((row) => {
    const thumb = row.product.images[0];
    const reply = row.replies[0];
    return {
      id: row.id,
      displayName: row.displayName,
      rating: row.rating,
      title: row.title,
      bodyExcerpt: makeExcerpt(row.body),
      status: row.status,
      source: row.source,
      submittedAt: (row.originalPublishedAt ?? row.createdAt).toISOString(),
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      product: {
        id: row.product.id,
        name: row.product.name,
        slug: row.product.slug,
        thumbnailUrl: thumb ? resolveCatalogueMediaUrl(thumb.source, thumb.storageKey) : null,
        publication: row.product.publication,
      },
      hasOfficialReply: Boolean(reply),
      officialReplyVisible: Boolean(reply?.visible),
      verifiedPurchase: verifiedMap.has(row.id),
    };
  });

  return {
    items,
    stats,
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getAdminReviewDetail(
  reviewId: string,
  includePrivateEmail: boolean,
  db: PrismaClient | Prisma.TransactionClient = getPrisma(),
): Promise<AdminReviewDetailDto | null> {
  const row = await db.productReview.findUnique({
    where: { id: reviewId },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          publication: true,
          images: {
            orderBy: { position: "asc" },
            take: 1,
            select: { source: true, storageKey: true },
          },
        },
      },
      images: { orderBy: { position: "asc" } },
      moderationHistory: { orderBy: [{ changedAt: "desc" }, { id: "desc" }] },
      replies: {
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
        take: 1,
        include: {
          histories: { orderBy: [{ changedAt: "desc" }, { id: "desc" }] },
        },
      },
    },
  });

  if (!row) return null;

  const verifiedMap = await resolveVerifiedPurchaseMap([row], db);
  const verifiedMatch = verifiedMap.get(row.id);
  const thumb = row.product.images[0];
  const replyRow = row.replies[0] ?? null;

  return {
    id: row.id,
    displayName: row.displayName,
    email: includePrivateEmail ? row.email : null,
    rating: row.rating,
    title: row.title,
    body: row.body,
    status: row.status,
    source: row.source,
    legacyId: row.legacyId,
    privacyPolicyVersion: row.privacyPolicyVersion,
    privacyAcknowledgedAt: row.privacyAcknowledgedAt ? row.privacyAcknowledgedAt.toISOString() : null,
    originalPublishedAt: row.originalPublishedAt ? row.originalPublishedAt.toISOString() : null,
    approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    product: {
      id: row.product.id,
      name: row.product.name,
      slug: row.product.slug,
      thumbnailUrl: thumb ? resolveCatalogueMediaUrl(thumb.source, thumb.storageKey) : null,
      publication: row.product.publication,
    },
    images: row.images
      .map((img) => {
        const url = resolveCatalogueMediaUrl(img.source, img.storageKey);
        return url ? { url, alt: img.alt } : null;
      })
      .filter((x): x is { url: string; alt: string } => x !== null),
    verifiedPurchase: verifiedMatch
      ? {
          verified: true,
          orderReference: verifiedMatch.orderReference,
          paidAt: verifiedMatch.paidAt ? verifiedMatch.paidAt.toISOString() : null,
          note: `Matched paid order ${verifiedMatch.orderReference}.`,
        }
      : {
          verified: false,
          orderReference: null,
          paidAt: null,
          note:
            row.source === "WOOCOMMERCE"
              ? "Legacy imported review — no order record in current store database."
              : "Unverified guest submission (no matching paid order found).",
        },
    moderationHistory: row.moderationHistory.map((h) => ({
      id: h.id,
      previousStatus: h.previousStatus,
      status: h.status,
      reason: h.reason,
      actorEmail: h.actorEmail,
      changedAt: h.changedAt.toISOString(),
    })),
    reply: replyRow
      ? {
          id: replyRow.id,
          authorName: OFFICIAL_REVIEW_REPLY_AUTHOR,
          body: replyRow.body,
          visible: replyRow.visible,
          publishedAt: replyRow.publishedAt
            ? replyRow.publishedAt.toISOString()
            : replyRow.originalPublishedAt
              ? replyRow.originalPublishedAt.toISOString()
              : null,
          unpublishedAt: replyRow.unpublishedAt ? replyRow.unpublishedAt.toISOString() : null,
          createdByEmail: replyRow.createdByEmail,
          updatedByEmail: replyRow.updatedByEmail,
          createdAt: replyRow.createdAt.toISOString(),
          updatedAt: replyRow.updatedAt.toISOString(),
          histories: replyRow.histories.map((rh) => ({
            id: rh.id,
            action: rh.action,
            previousBody: rh.previousBody,
            body: rh.body,
            previousVisible: rh.previousVisible,
            visible: rh.visible,
            actorEmail: rh.actorEmail,
            changedAt: rh.changedAt.toISOString(),
          })),
        }
      : null,
  };
}

export async function moderateAdminReview(
  reviewId: string,
  input: { action: AdminReviewModerationAction; reason?: string | null },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; review: AdminReviewDetailDto } | ServiceFailure> {
  const reason = sanitizeModerationReason(input.reason);
  if ((input.action === "REJECT" || input.action === "SPAM") && !reason) {
    return {
      ok: false,
      status: 422,
      code: "MODERATION_REASON_REQUIRED",
      message: "Provide an internal moderation reason when rejecting or marking a review as spam.",
    };
  }

  const now = new Date();
  const txResult = await db.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM ProductReview WHERE id = ${reviewId} FOR UPDATE
    `;
    if (lockedRows.length === 0) {
      return { ok: false as const, status: 404, code: "REVIEW_NOT_FOUND", message: "Review not found." };
    }

    const current = await tx.productReview.findUniqueOrThrow({
      where: { id: reviewId },
      select: { id: true, status: true, approvedAt: true, productId: true },
    });

    const transition = resolveModerationTargetStatus(current.status as AdminReviewStatus, input.action);
    if (!transition.ok) {
      return { ok: false as const, status: 409, code: "INVALID_STATUS_TRANSITION", message: transition.message };
    }

    await tx.productReview.update({
      where: { id: current.id },
      data: {
        status: transition.nextStatus,
        ...(transition.nextStatus === "APPROVED" && current.approvedAt === null
          ? { approvedAt: now }
          : {}),
      },
    });

    await tx.reviewModerationHistory.create({
      data: {
        reviewId: current.id,
        previousStatus: current.status,
        status: transition.nextStatus,
        reason,
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        changedAt: now,
      },
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "PRODUCT_REVIEW_MODERATED",
        targetType: "ProductReview",
        targetRef: current.id,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: {
          action: input.action,
          previousStatus: current.status,
          nextStatus: transition.nextStatus,
          hasReason: Boolean(reason),
        },
      },
      tx,
    );

    const detail = await getAdminReviewDetail(current.id, true, tx);
    return { ok: true as const, review: detail! };
  });

  return txResult;
}

export async function bulkModerateAdminReviews(
  input: {
    reviewIds: string[];
    action: AdminReviewModerationAction;
    reason?: string | null;
  },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<
  | {
      ok: true;
      updatedIds: string[];
      skipped: { id: string; reason: string }[];
    }
  | ServiceFailure
> {
  const uniqueIds = Array.from(new Set(input.reviewIds.filter(Boolean)));
  if (uniqueIds.length === 0 || uniqueIds.length > adminReviewLimits.maxBulkReviewIds) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_BULK_SELECTION",
      message: `Select between 1 and ${adminReviewLimits.maxBulkReviewIds} reviews for bulk moderation.`,
    };
  }

  const reason = sanitizeModerationReason(input.reason);
  if ((input.action === "REJECT" || input.action === "SPAM") && !reason) {
    return {
      ok: false,
      status: 422,
      code: "MODERATION_REASON_REQUIRED",
      message: "Provide an internal moderation reason for bulk rejection or spam classification.",
    };
  }

  const now = new Date();
  const updatedIds: string[] = [];
  const skipped: { id: string; reason: string }[] = [];

  await db.$transaction(async (tx) => {
    for (const reviewId of uniqueIds) {
      const current = await tx.productReview.findUnique({
        where: { id: reviewId },
        select: { id: true, status: true, approvedAt: true },
      });
      if (!current) {
        skipped.push({ id: reviewId, reason: "Review not found." });
        continue;
      }

      const transition = resolveModerationTargetStatus(current.status as AdminReviewStatus, input.action);
      if (!transition.ok) {
        skipped.push({ id: reviewId, reason: transition.message });
        continue;
      }

      await tx.productReview.update({
        where: { id: current.id },
        data: {
          status: transition.nextStatus,
          ...(transition.nextStatus === "APPROVED" && current.approvedAt === null
            ? { approvedAt: now }
            : {}),
        },
      });

      await tx.reviewModerationHistory.create({
        data: {
          reviewId: current.id,
          previousStatus: current.status,
          status: transition.nextStatus,
          reason: reason ?? `Bulk action: ${input.action}`,
          actorAdminId: actor.admin.id,
          actorEmail: actor.admin.email,
          changedAt: now,
        },
      });

      updatedIds.push(current.id);
    }

    if (updatedIds.length > 0) {
      await recordAdminAuditEvent(
        {
          adminUserId: actor.admin.id,
          actorEmail: actor.admin.email,
          eventType: "PRODUCT_REVIEW_BULK_MODERATED",
          targetType: "ProductReview",
          targetRef: `count:${updatedIds.length}`,
          outcome: "SUCCESS",
          correlationId: actor.correlationId,
          metadata: {
            action: input.action,
            updatedCount: updatedIds.length,
            skippedCount: skipped.length,
            hasReason: Boolean(reason),
          },
        },
        tx,
      );
    }
  });

  if (updatedIds.length === 0) {
    return {
      ok: false,
      status: 409,
      code: "NO_ELIGIBLE_REVIEWS",
      message: skipped[0]?.reason || "None of the selected reviews can transition with that action.",
    };
  }

  return { ok: true, updatedIds, skipped };
}

export async function saveOfficialReviewReply(
  reviewId: string,
  input: { body: unknown; publish?: boolean },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; review: AdminReviewDetailDto } | ServiceFailure> {
  const validated = validateOfficialReplyBody(input.body);
  if (!validated.ok) {
    return { ok: false, status: 422, code: "INVALID_REPLY_BODY", message: validated.message };
  }

  const now = new Date();
  const txResult = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM ProductReview WHERE id = ${reviewId} FOR UPDATE
    `;
    if (locked.length === 0) {
      return { ok: false as const, status: 404, code: "REVIEW_NOT_FOUND", message: "Review not found." };
    }

    const review = await tx.productReview.findUniqueOrThrow({
      where: { id: reviewId },
      include: {
        replies: { orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }], take: 1 },
      },
    });

    if (review.status === "SPAM") {
      return {
        ok: false as const,
        status: 409,
        code: "SPAM_REVIEW_REPLY_BLOCKED",
        message: "Official responses cannot be created on spam-classified reviews.",
      };
    }

    const existing = review.replies[0] ?? null;
    const nextVisible = input.publish === true ? true : (existing ? existing.visible : false);

    if (!existing) {
      const created = await tx.reviewReply.create({
        data: {
          reviewId: review.id,
          authorName: OFFICIAL_REVIEW_REPLY_AUTHOR,
          body: validated.body,
          visible: nextVisible,
          publishedAt: nextVisible ? now : null,
          createdByAdminId: actor.admin.id,
          createdByEmail: actor.admin.email,
          updatedByAdminId: actor.admin.id,
          updatedByEmail: actor.admin.email,
        },
        select: { id: true },
      });

      await tx.reviewReplyHistory.create({
        data: {
          replyId: created.id,
          action: nextVisible ? "CREATED_AND_PUBLISHED" : "CREATED",
          previousBody: null,
          body: validated.body,
          previousVisible: null,
          visible: nextVisible,
          actorAdminId: actor.admin.id,
          actorEmail: actor.admin.email,
          changedAt: now,
        },
      });
    } else {
      const becameVisible = !existing.visible && nextVisible;
      await tx.reviewReply.update({
        where: { id: existing.id },
        data: {
          authorName: OFFICIAL_REVIEW_REPLY_AUTHOR,
          body: validated.body,
          visible: nextVisible,
          ...(becameVisible ? { publishedAt: now, unpublishedAt: null } : {}),
          updatedByAdminId: actor.admin.id,
          updatedByEmail: actor.admin.email,
        },
      });

      await tx.reviewReplyHistory.create({
        data: {
          replyId: existing.id,
          action: becameVisible ? "EDITED_AND_PUBLISHED" : "EDITED",
          previousBody: existing.body,
          body: validated.body,
          previousVisible: existing.visible,
          visible: nextVisible,
          actorAdminId: actor.admin.id,
          actorEmail: actor.admin.email,
          changedAt: now,
        },
      });
    }

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "PRODUCT_REVIEW_REPLY_SAVED",
        targetType: "ProductReview",
        targetRef: review.id,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: {
          visible: nextVisible,
          reviewStatus: review.status,
          bodyLength: validated.body.length,
        },
      },
      tx,
    );

    const detail = await getAdminReviewDetail(review.id, true, tx);
    return { ok: true as const, review: detail! };
  });

  return txResult;
}

export async function setOfficialReviewReplyVisibility(
  reviewId: string,
  visible: boolean,
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; review: AdminReviewDetailDto } | ServiceFailure> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const reply = await tx.reviewReply.findFirst({
      where: { reviewId },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    });

    if (!reply) {
      return {
        ok: false as const,
        status: 404,
        code: "REPLY_NOT_FOUND",
        message: "No official RV Brothers response exists for this review yet.",
      };
    }

    await tx.reviewReply.update({
      where: { id: reply.id },
      data: {
        authorName: OFFICIAL_REVIEW_REPLY_AUTHOR,
        visible,
        ...(visible ? { publishedAt: now, unpublishedAt: null } : { unpublishedAt: now }),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });

    await tx.reviewReplyHistory.create({
      data: {
        replyId: reply.id,
        action: visible ? "PUBLISHED" : "UNPUBLISHED",
        previousBody: reply.body,
        body: reply.body,
        previousVisible: reply.visible,
        visible,
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        changedAt: now,
      },
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: visible ? "PRODUCT_REVIEW_REPLY_PUBLISHED" : "PRODUCT_REVIEW_REPLY_UNPUBLISHED",
        targetType: "ProductReview",
        targetRef: reviewId,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: { replyId: reply.id, visible },
      },
      tx,
    );

    const detail = await getAdminReviewDetail(reviewId, true, tx);
    return { ok: true as const, review: detail! };
  });
}
