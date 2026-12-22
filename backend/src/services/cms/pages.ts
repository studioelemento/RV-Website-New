import "server-only";
import { createHash, randomBytes } from "node:crypto";
import {
  isSafeCmsUrl,
  sanitizeCmsPlainText,
  type CmsPageAdminDto,
  type CmsPageSlug,
  type CmsPageSummaryDto,
  type PublicCmsPageDto,
} from "@shared/cms";
import type { AdminProfileDto } from "@shared/admin";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { DEFAULT_CMS_PAGES } from "@/services/cms/default-content";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

/**
 * Recursively sanitizes structured CMS JSON fields:
 * - Blocks `javascript:`, `data:`, `vbscript:` URLs on link/image/href fields.
 * - Strips `<script>` tags and arbitrary HTML from plain string values.
 */
function sanitizeCmsJsonValue(key: string, value: unknown): unknown {
  if (typeof value === "string") {
    const lower = key.toLowerCase();
    if (lower.includes("href") || lower.includes("url") || lower.includes("image") || lower.includes("src")) {
      return isSafeCmsUrl(value) ? value.trim().slice(0, 512) : "";
    }
    return sanitizeCmsPlainText(value, 4000);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeCmsJsonValue(key, item));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      out[k] = sanitizeCmsJsonValue(k, v);
    }
    return out;
  }
  return value;
}

function hashPreviewToken(raw: string): string {
  return createHash("sha256").update(`cms-preview:${raw.trim()}`).digest("hex");
}

/**
 * Idempotent CMS content seeder: creates missing pages & sections from verified corporate
 * content without EVER overwriting subsequent administrator edits.
 */
export async function ensureDefaultCmsPagesSeeded(db: PrismaClient = getPrisma()): Promise<{ createdPages: number; createdSections: number }> {
  let createdPages = 0;
  let createdSections = 0;

  for (const def of DEFAULT_CMS_PAGES) {
    let page = await db.cmsPage.findUnique({ where: { slug: def.slug } });
    if (!page) {
      page = await db.cmsPage.create({
        data: {
          slug: def.slug,
          title: def.title,
          draftVersion: 1,
          publishedVersion: 1,
        },
      });
      createdPages += 1;
    }

    for (const sec of def.sections) {
      const existingSec = await db.cmsPageSection.findUnique({
        where: { pageId_sectionKey: { pageId: page.id, sectionKey: sec.sectionKey } },
      });
      if (!existingSec) {
        await db.cmsPageSection.create({
          data: {
            pageId: page.id,
            sectionKey: sec.sectionKey,
            label: sec.label,
            displayOrder: sec.displayOrder,
            isVisible: true,
            draftJson: sec.data as Prisma.InputJsonValue,
            publishedJson: sec.data as Prisma.InputJsonValue,
          },
        });
        createdSections += 1;
      }
    }

    const existingVer = await db.cmsPageVersion.findUnique({
      where: { pageId_version: { pageId: page.id, version: 1 } },
    });
    if (!existingVer) {
      await db.cmsPageVersion.create({
        data: {
          pageId: page.id,
          version: 1,
          status: "PUBLISHED",
          snapshotJson: def.sections.map((s) => ({ ...s, isVisible: true })) as unknown as Prisma.InputJsonValue,
          note: "Initial migration from verified corporate website content",
          publishedAt: new Date(),
        },
      });
    }
  }

  return { createdPages, createdSections };
}

export async function listCmsPagesAdmin(db: PrismaClient = getPrisma()): Promise<CmsPageSummaryDto[]> {
  await ensureDefaultCmsPagesSeeded(db);
  const rows = await db.cmsPage.findMany({
    orderBy: { slug: "asc" },
    include: { _count: { select: { sections: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug as CmsPageSlug,
    title: r.title,
    draftVersion: r.draftVersion,
    publishedVersion: r.publishedVersion,
    sectionCount: r._count.sections,
    updatedAt: r.updatedAt.toISOString(),
    updatedByEmail: r.updatedByEmail,
  }));
}

export async function getCmsPageAdmin(
  slug: string,
  db: PrismaClient = getPrisma(),
): Promise<CmsPageAdminDto | null> {
  await ensureDefaultCmsPagesSeeded(db);
  const page = await db.cmsPage.findUnique({
    where: { slug },
    include: {
      sections: { orderBy: { displayOrder: "asc" } },
      versions: { orderBy: { version: "desc" }, take: 25 },
    },
  });
  if (!page) return null;

  return {
    id: page.id,
    slug: page.slug as CmsPageSlug,
    title: page.title,
    draftVersion: page.draftVersion,
    publishedVersion: page.publishedVersion,
    updatedAt: page.updatedAt.toISOString(),
    updatedByEmail: page.updatedByEmail,
    sections: page.sections.map((s) => ({
      id: s.id,
      sectionKey: s.sectionKey,
      label: s.label,
      displayOrder: s.displayOrder,
      isVisible: s.isVisible,
      draftJson: (s.draftJson as Record<string, unknown>) ?? {},
      publishedJson: (s.publishedJson as Record<string, unknown> | null) ?? null,
      updatedByEmail: s.updatedByEmail,
      updatedAt: s.updatedAt.toISOString(),
    })),
    versions: page.versions.map((v) => ({
      id: v.id,
      version: v.version,
      status: v.status,
      note: v.note,
      createdByEmail: v.createdByEmail,
      publishedAt: v.publishedAt ? v.publishedAt.toISOString() : null,
      createdAt: v.createdAt.toISOString(),
    })),
  };
}

export async function saveCmsPageDraft(
  slug: string,
  input: {
    expectedUpdatedAt?: string | null;
    sections: { sectionKey: string; displayOrder: number; isVisible: boolean; draftJson: Record<string, unknown> }[];
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; page: CmsPageAdminDto } | ServiceError> {
  await ensureDefaultCmsPagesSeeded(db);
  const page = await db.cmsPage.findUnique({ where: { slug }, include: { sections: true } });
  if (!page) return { ok: false, status: 404, code: "PAGE_NOT_FOUND", message: "CMS page not found." };

  // Optimistic concurrency check
  if (input.expectedUpdatedAt && new Date(input.expectedUpdatedAt).getTime() !== page.updatedAt.getTime()) {
    return {
      ok: false,
      status: 409,
      code: "CONCURRENT_EDIT_CONFLICT",
      message: "This page was modified by another session. Refresh to load the latest draft before saving.",
    };
  }

  await db.$transaction(async (tx) => {
    for (const s of input.sections) {
      const existing = page.sections.find((row) => row.sectionKey === s.sectionKey);
      if (!existing) continue;
      const cleanData = sanitizeCmsJsonValue("root", s.draftJson) as Prisma.InputJsonValue;
      await tx.cmsPageSection.update({
        where: { id: existing.id },
        data: {
          displayOrder: Number.isInteger(s.displayOrder) ? s.displayOrder : existing.displayOrder,
          isVisible: Boolean(s.isVisible),
          draftJson: cleanData,
          updatedByAdminId: actor.admin.id,
          updatedByEmail: actor.admin.email,
        },
      });
    }
    await tx.cmsPage.update({
      where: { id: page.id },
      data: {
        draftVersion: { increment: 1 },
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "CMS_DRAFT_SAVED",
      targetType: "CmsPage",
      targetRef: slug,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { sectionCount: input.sections.length },
    },
    db,
  );

  return { ok: true, page: (await getCmsPageAdmin(slug, db))! };
}

export async function publishCmsPage(
  slug: string,
  note: string | null | undefined,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; page: CmsPageAdminDto } | ServiceError> {
  await ensureDefaultCmsPagesSeeded(db);
  const page = await db.cmsPage.findUnique({ where: { slug }, include: { sections: { orderBy: { displayOrder: "asc" } } } });
  if (!page) return { ok: false, status: 404, code: "PAGE_NOT_FOUND", message: "CMS page not found." };

  const nextVer = Math.max(page.draftVersion, page.publishedVersion) + 1;
  const now = new Date();
  const snapshot = page.sections.map((s) => ({
    sectionKey: s.sectionKey,
    label: s.label,
    displayOrder: s.displayOrder,
    isVisible: s.isVisible,
    data: s.draftJson,
  }));

  await db.$transaction(async (tx) => {
    for (const s of page.sections) {
      await tx.cmsPageSection.update({
        where: { id: s.id },
        data: {
          publishedJson: s.draftJson as Prisma.InputJsonValue,
          updatedByAdminId: actor.admin.id,
          updatedByEmail: actor.admin.email,
        },
      });
    }
    await tx.cmsPageVersion.create({
      data: {
        pageId: page.id,
        version: nextVer,
        status: "PUBLISHED",
        snapshotJson: snapshot as Prisma.InputJsonValue,
        note: note?.trim().slice(0, 300) || `Published version ${nextVer}`,
        createdByAdminId: actor.admin.id,
        createdByEmail: actor.admin.email,
        publishedAt: now,
      },
    });
    await tx.cmsPage.update({
      where: { id: page.id },
      data: {
        draftVersion: nextVer,
        publishedVersion: nextVer,
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "CMS_PAGE_PUBLISHED",
      targetType: "CmsPage",
      targetRef: slug,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { version: nextVer },
    },
    db,
  );

  return { ok: true, page: (await getCmsPageAdmin(slug, db))! };
}

export async function restoreCmsVersionToDraft(
  slug: string,
  version: number,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; page: CmsPageAdminDto } | ServiceError> {
  const page = await db.cmsPage.findUnique({ where: { slug }, include: { sections: true } });
  if (!page) return { ok: false, status: 404, code: "PAGE_NOT_FOUND", message: "CMS page not found." };
  const targetVer = await db.cmsPageVersion.findUnique({ where: { pageId_version: { pageId: page.id, version } } });
  if (!targetVer) return { ok: false, status: 404, code: "VERSION_NOT_FOUND", message: "Historical version not found." };

  const snapSections = Array.isArray(targetVer.snapshotJson)
    ? (targetVer.snapshotJson as { sectionKey: string; displayOrder?: number; isVisible?: boolean; data?: Record<string, unknown> }[])
    : [];

  await db.$transaction(async (tx) => {
    for (const snap of snapSections) {
      const existing = page.sections.find((s) => s.sectionKey === snap.sectionKey);
      if (!existing) continue;
      await tx.cmsPageSection.update({
        where: { id: existing.id },
        data: {
          displayOrder: snap.displayOrder ?? existing.displayOrder,
          isVisible: snap.isVisible ?? existing.isVisible,
          draftJson: (snap.data ?? {}) as Prisma.InputJsonValue,
          updatedByAdminId: actor.admin.id,
          updatedByEmail: actor.admin.email,
        },
      });
    }
    await tx.cmsPage.update({
      where: { id: page.id },
      data: {
        draftVersion: { increment: 1 },
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "CMS_VERSION_RESTORED_TO_DRAFT",
      targetType: "CmsPage",
      targetRef: slug,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { restoredFromVersion: version },
    },
    db,
  );

  return { ok: true, page: (await getCmsPageAdmin(slug, db))! };
}

export async function issueCmsPreviewToken(
  slug: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; token: string; expiresAt: string } | ServiceError> {
  const page = await db.cmsPage.findUnique({ where: { slug } });
  if (!page) return { ok: false, status: 404, code: "PAGE_NOT_FOUND", message: "CMS page not found." };
  const rawToken = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 60_000);
  await db.cmsPreviewToken.create({
    data: {
      pageId: page.id,
      tokenHash: hashPreviewToken(rawToken),
      expiresAt,
      createdByAdminId: actor.admin.id,
    },
  });
  return { ok: true, token: rawToken, expiresAt: expiresAt.toISOString() };
}

export async function getCmsPreviewByToken(
  rawToken: string,
  db: PrismaClient = getPrisma(),
): Promise<PublicCmsPageDto | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const tok = await db.cmsPreviewToken.findUnique({
    where: { tokenHash: hashPreviewToken(rawToken) },
    include: { page: { include: { sections: { orderBy: { displayOrder: "asc" } } } } },
  });
  if (!tok || tok.revokedAt || tok.expiresAt <= new Date()) return null;
  return {
    slug: tok.page.slug as CmsPageSlug,
    title: tok.page.title,
    publishedVersion: tok.page.draftVersion,
    sections: tok.page.sections.map((s) => ({
      sectionKey: s.sectionKey,
      displayOrder: s.displayOrder,
      isVisible: s.isVisible,
      data: (s.draftJson as Record<string, unknown>) ?? {},
    })),
  };
}

/**
 * Public published-only CMS read.
 * Reads strictly from the latest immutable PUBLISHED `CmsPageVersion.snapshotJson` so
 * draft edits — including content changes, section visibility toggles, and section
 * reordering — can NEVER leak onto the public website before explicit publication.
 * Hidden sections (`isVisible: false`) are preserved with `data: {}` so static fallback
 * data never silently resurrects an intentionally hidden section.
 */
export async function getPublicPublishedCmsPage(
  slug: string,
  db: PrismaClient = getPrisma(),
): Promise<PublicCmsPageDto | null> {
  const page = await db.cmsPage.findUnique({
    where: { slug },
    include: {
      versions: {
        where: { status: "PUBLISHED" },
        orderBy: { version: "desc" },
        take: 1,
      },
      sections: { orderBy: { displayOrder: "asc" } },
    },
  });
  if (!page || page.publishedVersion <= 0) return null;

  const latestPublished = page.versions[0];
  if (latestPublished && Array.isArray(latestPublished.snapshotJson)) {
    type SnapItem = {
      sectionKey?: string;
      displayOrder?: number;
      isVisible?: boolean;
      data?: Record<string, unknown>;
    };
    const snap = latestPublished.snapshotJson as SnapItem[];
    return {
      slug: page.slug as CmsPageSlug,
      title: page.title,
      publishedVersion: latestPublished.version,
      sections: snap
        .filter((s): s is SnapItem & { sectionKey: string } => typeof s.sectionKey === "string")
        .map((s, idx) => {
          const visible = s.isVisible !== false && s.data !== undefined && s.data !== null;
          return {
            sectionKey: s.sectionKey,
            displayOrder: typeof s.displayOrder === "number" ? s.displayOrder : idx,
            isVisible: visible,
            data: visible ? (s.data ?? {}) : {},
          };
        })
        .sort((a, b) => a.displayOrder - b.displayOrder),
    };
  }

  return {
    slug: page.slug as CmsPageSlug,
    title: page.title,
    publishedVersion: page.publishedVersion,
    sections: page.sections.map((s) => ({
      sectionKey: s.sectionKey,
      displayOrder: s.displayOrder,
      isVisible: Boolean(s.isVisible && s.publishedJson !== null),
      data: s.isVisible && s.publishedJson !== null ? ((s.publishedJson as Record<string, unknown>) ?? {}) : {},
    })),
  };
}
