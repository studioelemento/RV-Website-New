import "server-only";
import type { AdminPolicyListItemDto } from "@shared/cms";
import type { AdminProfileDto } from "@shared/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

const POLICY_LABELS: Record<string, string> = {
  PRIVACY_POLICY: "Privacy Policy",
  TERMS_AND_CONDITIONS: "Terms & Conditions",
  SHIPPING_POLICY: "Shipping Policy",
  RETURN_REFUND_POLICY: "Cancellation, Returns & Refund Policy",
};

export async function listAdminPolicies(db: PrismaClient = getPrisma()): Promise<AdminPolicyListItemDto[]> {
  const rows = await db.websitePolicy.findMany({
    orderBy: { slug: "asc" },
    include: { versions: { orderBy: { versionNumber: "desc" } } },
  });

  return rows.map((p) => {
    const pub = p.versions.find((v) => v.status === "PUBLISHED") ?? null;
    const draft = p.versions.find((v) => v.status === "DRAFT") ?? null;
    const latestTitle = pub?.title ?? draft?.title ?? POLICY_LABELS[p.policyType] ?? p.slug;
    return {
      id: p.id,
      slug: p.slug,
      type: p.policyType,
      title: latestTitle,
      publishedVersionNumber: pub?.versionNumber ?? null,
      draftVersionNumber: draft?.versionNumber ?? null,
      versions: p.versions.map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        versionCode: v.versionCode,
        status: v.status,
        title: v.title,
        summary: v.summary,
        contentHtml: v.contentHtml,
        effectiveAt: v.effectiveAt ? v.effectiveAt.toISOString() : null,
        isCompleteLegalText: v.isCompleteLegalText,
        publishedAt: v.publishedAt ? v.publishedAt.toISOString() : null,
        updatedAt: v.updatedAt.toISOString(),
      })),
    };
  });
}

export async function updateAdminPolicyDraft(
  versionId: string,
  input: { title: string; summary?: string; contentHtml: string; effectiveAt?: string | null; isCompleteLegalText?: boolean },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const row = await db.websitePolicyVersion.findUnique({ where: { id: versionId } });
  if (!row) return { ok: false, status: 404, code: "VERSION_NOT_FOUND", message: "Policy version not found." };
  if (row.status === "PUBLISHED") {
    return { ok: false, status: 409, code: "IMMUTABLE_PUBLISHED_VERSION", message: "Published policy versions are immutable. Create a new draft instead." };
  }
  const safeHtml = input.contentHtml.replace(/<script[\s\S]*?<\/script>/gi, "").trim();
  await db.websitePolicyVersion.update({
    where: { id: versionId },
    data: {
      title: input.title.trim().slice(0, 200),
      summary: (input.summary?.trim() || row.summary).slice(0, 500),
      contentHtml: safeHtml,
      effectiveAt: input.effectiveAt ? new Date(input.effectiveAt) : null,
      isCompleteLegalText: Boolean(input.isCompleteLegalText),
      ownerEdited: true,
    },
  });
  await db.websitePolicyAuditLog.create({
    data: {
      policyId: row.policyId,
      versionId: row.id,
      action: "DRAFT_UPDATED",
      actorLabel: actor.admin.email.slice(0, 120),
      note: "Draft updated via Admin Policies CMS",
    },
  });
  return { ok: true };
}

export async function publishAdminPolicyVersion(
  versionId: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const row = await db.websitePolicyVersion.findUnique({ where: { id: versionId } });
  if (!row) return { ok: false, status: 404, code: "VERSION_NOT_FOUND", message: "Policy version not found." };
  if (!row.isCompleteLegalText) {
    return {
      ok: false,
      status: 422,
      code: "POLICY_INCOMPLETE",
      message: "Incomplete legal policy drafts cannot be published. Complete all required legal text and mark it complete first.",
    };
  }
  if (!row.effectiveAt) {
    return {
      ok: false,
      status: 422,
      code: "EFFECTIVE_DATE_REQUIRED",
      message: "Specify an effective date before publishing this policy version.",
    };
  }

  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.websitePolicyVersion.updateMany({
      where: { policyId: row.policyId, status: "PUBLISHED" },
      data: { status: "ARCHIVED" },
    });
    await tx.websitePolicyVersion.update({
      where: { id: row.id },
      data: { status: "PUBLISHED", publishedAt: now, publishedByLabel: actor.admin.email.slice(0, 120) },
    });
    await tx.websitePolicy.update({
      where: { id: row.policyId },
      data: { currentPublishedVersionId: row.id },
    });
    await tx.websitePolicyAuditLog.create({
      data: {
        policyId: row.policyId,
        versionId: row.id,
        action: "PUBLISHED",
        actorLabel: actor.admin.email.slice(0, 120),
        note: `Published version ${row.versionCode}`,
      },
    });
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "POLICY_VERSION_PUBLISHED",
      targetType: "WebsitePolicyVersion",
      targetRef: row.id,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );
  return { ok: true };
}
