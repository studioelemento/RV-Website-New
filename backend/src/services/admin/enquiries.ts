import "server-only";
import { csvSafeCell, type AdminEnquiryListItemDto } from "@shared/cms";
import type { AdminProfileDto } from "@shared/admin";
import type { EnquiryCategory, EnquiryStatus, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

const ALLOWED_STATUSES = new Set(["NEW", "IN_PROGRESS", "AWAITING_RESPONSE", "RESOLVED", "CLOSED", "SPAM"]);
const ALLOWED_CATEGORIES = new Set([
  "GENERAL",
  "INDUSTRIAL_FASTENERS_BEARINGS",
  "EDUCATIONAL_TOYS",
  "FMCG_HEALTH_ESSENTIALS",
  "DISTRIBUTION_PARTNERSHIPS",
  "PRODUCT_ORDER_SUPPORT",
]);

export async function listAdminEnquiries(
  params: { id?: string; status?: string; category?: string; search?: string },
  db: PrismaClient = getPrisma(),
): Promise<AdminEnquiryListItemDto[]> {
  const statusFilter = params.status && ALLOWED_STATUSES.has(params.status) ? (params.status as EnquiryStatus) : undefined;
  const catFilter = params.category && ALLOWED_CATEGORIES.has(params.category) ? (params.category as EnquiryCategory) : undefined;

  const rows = await db.enquiry.findMany({
    where: {
      ...(params.id ? { id: params.id } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(catFilter ? { category: catFilter } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { reference: { contains: params.search.trim() } },
              { fullName: { contains: params.search.trim() } },
              { subject: { contains: params.search.trim() } },
              { email: { contains: params.search.trim() } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 150,
    include: {
      notes: { orderBy: { createdAt: "desc" } },
      statusHistory: { orderBy: { changedAt: "desc" } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    reference: r.reference,
    fullName: r.fullName,
    organisation: r.organisation,
    email: r.email,
    mobile: r.mobile,
    category: r.category,
    subject: r.subject,
    message: r.message,
    status: r.status,
    legalHold: r.legalHold,
    anonymizedAt: r.anonymizedAt ? r.anonymizedAt.toISOString() : null,
    sourcePage: r.sourcePage,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    notes: r.notes.map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt.toISOString() })),
    history: r.statusHistory.map((h) => ({
      id: h.id,
      previousStatus: h.previousStatus,
      status: h.status,
      changedAt: h.changedAt.toISOString(),
    })),
  }));
}

export async function updateAdminEnquiry(
  id: string,
  input: { status?: string; legalHold?: boolean },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const existing = await db.enquiry.findUnique({ where: { id } });
  if (!existing) return { ok: false, status: 404, code: "NOT_FOUND", message: "Enquiry not found." };
  if (input.status && !ALLOWED_STATUSES.has(input.status)) {
    return { ok: false, status: 422, code: "INVALID_STATUS", message: "Unsupported enquiry status." };
  }

  await db.$transaction(async (tx) => {
    const nextStatus = (input.status ?? existing.status) as EnquiryStatus;
    await tx.enquiry.update({
      where: { id },
      data: {
        status: nextStatus,
        legalHold: typeof input.legalHold === "boolean" ? input.legalHold : existing.legalHold,
        resolvedAt: nextStatus === "RESOLVED" || nextStatus === "CLOSED" ? (existing.resolvedAt ?? new Date()) : existing.resolvedAt,
      },
    });
    if (input.status && input.status !== existing.status) {
      await tx.enquiryStatusHistory.create({
        data: { enquiryId: id, previousStatus: existing.status, status: nextStatus },
      });
    }
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "ENQUIRY_UPDATED",
      targetType: "Enquiry",
      targetRef: existing.reference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { status: input.status, legalHold: input.legalHold },
    },
    db,
  );
  return { ok: true };
}

export async function addAdminEnquiryNote(
  id: string,
  content: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const clean = content.trim().slice(0, 1000);
  if (clean.length < 2) return { ok: false, status: 422, code: "INVALID_NOTE", message: "Enter an internal note." };
  const existing = await db.enquiry.findUnique({ where: { id } });
  if (!existing) return { ok: false, status: 404, code: "NOT_FOUND", message: "Enquiry not found." };
  await db.enquiryNote.create({ data: { enquiryId: id, content: clean } });
  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "ENQUIRY_NOTE_ADDED",
      targetType: "Enquiry",
      targetRef: existing.reference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );
  return { ok: true };
}

export async function exportAdminEnquiriesCsv(db: PrismaClient = getPrisma()): Promise<string> {
  const rows = await listAdminEnquiries({}, db);
  const header = ["Reference", "Name", "Organisation", "Email", "Mobile", "Category", "Status", "Subject", "Legal Hold", "Created At"].map(csvSafeCell).join(",");
  const lines = rows.map((r) =>
    [r.reference, r.fullName, r.organisation, r.email, r.mobile, r.category, r.status, r.subject, r.legalHold ? "YES" : "NO", r.createdAt]
      .map(csvSafeCell)
      .join(","),
  );
  return [header, ...lines].join("\r\n");
}
