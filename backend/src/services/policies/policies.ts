import "server-only";
import { publicSiteEnabled } from "@shared/production-features";
import { sanitizeArticleRichTextHtml } from "@shared/article-rich-text";
import {
  extractPolicyHeadings,
  policySlugByType,
  policyTypeBySlug,
  type CheckoutPolicyVersions,
  type PolicyType,
  type PublicPolicyDocument,
} from "@shared/policies";
import { getPrisma } from "@/db/client";
import type { PrismaClient } from "@/generated/prisma/client";

export type PolicyDb = Pick<
  PrismaClient,
  "websitePolicy" | "websitePolicyVersion" | "websitePolicyAuditLog" | "$transaction"
>;

export function policyBackendEnabled(): boolean {
  return (
    publicSiteEnabled() || process.env.NODE_ENV === "development"
    || process.env.ENABLE_SITE_PREVIEW === "true"
    || process.env.ENABLE_POLICY_PREVIEW === "true"
  );
}

function allowPreviewDraftFallback(): boolean {
  return (
    process.env.NODE_ENV !== "production"
    || process.env.ENABLE_SITE_PREVIEW === "true"
    || process.env.ENABLE_POLICY_PREVIEW === "true"
  );
}

function mapVersionToPublic(
  policyType: PolicyType,
  slug: string,
  version: {
    versionNumber: number;
    versionCode: string;
    status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
    title: string;
    summary: string;
    contentHtml: string;
    seoTitle: string | null;
    seoDescription: string | null;
    isCompleteLegalText: boolean;
    effectiveAt: Date | null;
    publishedAt: Date | null;
  },
): PublicPolicyDocument {
  const sanitizedHtml = sanitizeArticleRichTextHtml(version.contentHtml);
  return {
    policyType,
    slug,
    title: version.title,
    summary: version.summary,
    versionNumber: version.versionNumber,
    versionCode: version.versionCode,
    status: version.status,
    isCompleteLegalText: version.isCompleteLegalText,
    isPreviewDraft: version.status !== "PUBLISHED" || !version.isCompleteLegalText,
    effectiveAt: version.effectiveAt ? version.effectiveAt.toISOString() : null,
    publishedAt: version.publishedAt ? version.publishedAt.toISOString() : null,
    contentHtml: sanitizedHtml,
    headings: extractPolicyHeadings(sanitizedHtml),
    seoTitle: version.seoTitle ?? `${version.title} | RV Brothers Business Consortium`,
    seoDescription: version.seoDescription ?? version.summary,
  };
}

export async function resolveEffectivePolicyByType(
  policyType: PolicyType,
  db: PolicyDb = getPrisma(),
  now = new Date(),
  allowDrafts = allowPreviewDraftFallback(),
): Promise<PublicPolicyDocument | null> {
  const policy = await db.websitePolicy.findUnique({
    where: { policyType },
    select: { id: true, slug: true },
  });
  if (!policy) return null;

  const requireComplete = process.env.NODE_ENV === "production";
  const published = await db.websitePolicyVersion.findFirst({
    where: {
      policyId: policy.id,
      status: "PUBLISHED",
      ...(requireComplete ? { isCompleteLegalText: true } : {}),
      OR: [{ effectiveAt: null }, { effectiveAt: { lte: now } }],
    },
    orderBy: [{ effectiveAt: "desc" }, { versionNumber: "desc" }],
  });

  if (published) {
    return mapVersionToPublic(policyType, policy.slug, published);
  }

  if (!allowDrafts) {
    return null;
  }

  const draft = await db.websitePolicyVersion.findFirst({
    where: {
      policyId: policy.id,
      status: "DRAFT",
    },
    orderBy: [{ versionNumber: "desc" }],
  });

  if (!draft) return null;
  return mapVersionToPublic(policyType, policy.slug, draft);
}

export async function resolveEffectivePolicyBySlug(
  slug: string,
  db: PolicyDb = getPrisma(),
  now = new Date(),
): Promise<PublicPolicyDocument | null> {
  const policyType = policyTypeBySlug[slug];
  if (!policyType) return null;
  return resolveEffectivePolicyByType(policyType, db, now);
}

export async function listEffectivePolicies(
  db: PolicyDb = getPrisma(),
  now = new Date(),
): Promise<PublicPolicyDocument[]> {
  const types: PolicyType[] = [
    "PRIVACY_POLICY",
    "TERMS_AND_CONDITIONS",
    "SHIPPING_POLICY",
    "RETURN_REFUND_POLICY",
  ];
  const docs = await Promise.all(types.map((t) => resolveEffectivePolicyByType(t, db, now)));
  return docs.filter((d): d is PublicPolicyDocument => d !== null);
}

export async function resolvePrivacyPolicyVersion(
  db: PolicyDb = getPrisma(),
  now = new Date(),
): Promise<string> {
  const doc = await resolveEffectivePolicyByType("PRIVACY_POLICY", db, now);
  return doc?.versionCode ?? "preview-draft-v1";
}

export async function resolveCheckoutPolicyVersions(
  db: PolicyDb = getPrisma(),
  now = new Date(),
): Promise<CheckoutPolicyVersions> {
  const [terms, privacy, shipping, returns] = await Promise.all([
    resolveEffectivePolicyByType("TERMS_AND_CONDITIONS", db, now),
    resolveEffectivePolicyByType("PRIVACY_POLICY", db, now),
    resolveEffectivePolicyByType("SHIPPING_POLICY", db, now),
    resolveEffectivePolicyByType("RETURN_REFUND_POLICY", db, now),
  ]);
  return {
    termsVersion: terms?.versionCode ?? "preview-draft-v1",
    privacyPolicyVersion: privacy?.versionCode ?? "preview-draft-v1",
    shippingPolicyVersion: shipping?.versionCode ?? "preview-draft-v1",
    returnRefundPolicyVersion: returns?.versionCode ?? "preview-draft-v1",
  };
}

export async function publishPolicyVersion(
  policyId: string,
  versionId: string,
  effectiveAt: Date,
  actorLabel: string,
  note: string | null,
  db: PrismaClient = getPrisma(),
): Promise<{ versionNumber: number; versionCode: string }> {
  return db.$transaction(async (tx) => {
    const version = await tx.websitePolicyVersion.findUnique({
      where: { id: versionId },
    });
    if (!version || version.policyId !== policyId) {
      throw new Error("POLICY_VERSION_NOT_FOUND");
    }
    if (version.status !== "DRAFT") {
      throw new Error("ONLY_DRAFT_CAN_BE_PUBLISHED");
    }
    if (!version.isCompleteLegalText) {
      throw new Error("INCOMPLETE_LEGAL_TEXT_CANNOT_PUBLISH");
    }

    const now = new Date();
    const updated = await tx.websitePolicyVersion.update({
      where: { id: versionId },
      data: {
        status: "PUBLISHED",
        effectiveAt,
        publishedAt: now,
        publishedByLabel: actorLabel,
      },
      select: { versionNumber: true, versionCode: true },
    });

    if (effectiveAt <= now) {
      await tx.websitePolicy.update({
        where: { id: policyId },
        data: { currentPublishedVersionId: versionId },
      });
    }

    await tx.websitePolicyAuditLog.create({
      data: {
        policyId,
        versionId,
        action: "PUBLISHED",
        actorLabel,
        note: note ?? `Published ${updated.versionCode}`,
      },
    });

    return updated;
  });
}

export async function restorePolicyVersionAsDraft(
  policyId: string,
  sourceVersionId: string,
  actorLabel: string,
  note: string | null,
  db: PrismaClient = getPrisma(),
): Promise<{ id: string; versionNumber: number; versionCode: string }> {
  return db.$transaction(async (tx) => {
    const source = await tx.websitePolicyVersion.findUnique({
      where: { id: sourceVersionId },
    });
    if (!source || source.policyId !== policyId) {
      throw new Error("POLICY_VERSION_NOT_FOUND");
    }

    const latest = await tx.websitePolicyVersion.findFirst({
      where: { policyId },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    });
    const nextNum = (latest?.versionNumber ?? 0) + 1;
    const nextCode = `v${nextNum}.0-draft`;

    const created = await tx.websitePolicyVersion.create({
      data: {
        policyId,
        versionNumber: nextNum,
        versionCode: nextCode,
        status: "DRAFT",
        title: source.title,
        summary: source.summary,
        contentHtml: source.contentHtml,
        changeSummary: note ?? `Restored from ${source.versionCode}`,
        seoTitle: source.seoTitle,
        seoDescription: source.seoDescription,
        isCompleteLegalText: source.isCompleteLegalText,
        ownerEdited: true,
      },
      select: { id: true, versionNumber: true, versionCode: true },
    });

    await tx.websitePolicyAuditLog.create({
      data: {
        policyId,
        versionId: created.id,
        action: "RESTORED_AS_DRAFT",
        actorLabel,
        note: note ?? `Restored ${source.versionCode} as new draft ${created.versionCode}`,
      },
    });

    return created;
  });
}

export { policySlugByType };
