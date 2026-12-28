import "server-only";
import { randomUUID } from "node:crypto";
import {
  maskEmailAddress,
  type EmailTemplateKey,
  type NotificationLogDto,
} from "@shared/phase10b";
import type { AdminProfileDto } from "@shared/admin";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { sendEmailViaConfiguredTransport } from "@/services/integrations/smtp";
import {
  ensureDefaultEmailTemplatesSeeded,
  renderSafeEmailTemplate,
} from "@/services/notifications/templates";

const RETRY_BACKOFF_MINUTES = [1, 5, 15, 60, 360] as const;

export async function enqueueBrandedNotification(
  params: {
    eventKey: string;
    eventType: string;
    templateKey: EmailTemplateKey;
    orderId?: string | null;
    referenceCode?: string | null;
    targetEmail: string;
    variables: Record<string, string | number | null | undefined>;
    isSensitive?: boolean;
  },
  db: PrismaClient | Prisma.TransactionClient = getPrisma(),
): Promise<{ created: boolean; eventKey: string }> {
  try {
    await db.notificationEvent.upsert({
      where: { eventKey: params.eventKey },
      create: {
        eventKey: params.eventKey,
        eventType: params.eventType,
        templateKey: params.templateKey,
        referenceCode: params.referenceCode?.slice(0, 60) ?? null,
        orderId: params.orderId ?? null,
        targetEmail: params.targetEmail.trim(),
        maskedRecipient: maskEmailAddress(params.targetEmail),
        payloadJson: params.variables as Prisma.InputJsonValue,
        status: "PENDING",
        attempts: 0,
        maxAttempts: 5,
        nextAttemptAt: new Date(),
        isSensitive: Boolean(params.isSensitive),
      },
      update: {},
    });
    return { created: true, eventKey: params.eventKey };
  } catch {
    return { created: false, eventKey: params.eventKey };
  }
}

/**
 * Durable, lease-claimed notification processor suitable for Hostinger Cron Jobs.
 * Uses atomic execution leases, bounded retries with exponential backoff, crash recovery,
 * and scrubs sensitive payload values (e.g. OTPs, tokens) once delivered or terminally failed.
 * Distinguishes SMTP acceptance (`SENT`) from confirmed inbox delivery.
 */
export async function processNotificationDeliveryBatch(
  db: PrismaClient = getPrisma(),
  now = new Date(),
  batchSize = 25,
): Promise<{
  claimed: number;
  sent: number;
  skippedDev: number;
  retried: number;
  permanentlyFailed: number;
}> {
  await ensureDefaultEmailTemplatesSeeded(db);
  const leaseOwner = `worker-${randomUUID().slice(0, 12)}`;
  const leaseUntil = new Date(now.getTime() + 120_000);

  const candidates = await db.notificationEvent.findMany({
    where: {
      OR: [
        { status: { in: ["PENDING", "RETRY_SCHEDULED"] }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
        { status: "PROCESSING", leaseExpiresAt: { lte: now } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: Math.max(1, Math.min(batchSize, 100)),
    select: { id: true },
  });

  let claimed = 0;
  let sent = 0;
  let skippedDev = 0;
  let retried = 0;
  let permanentlyFailed = 0;

  for (const cand of candidates) {
    const lock = await db.notificationEvent.updateMany({
      where: {
        id: cand.id,
        OR: [
          { status: { in: ["PENDING", "RETRY_SCHEDULED"] } },
          { status: "PROCESSING", leaseExpiresAt: { lte: now } },
        ],
      },
      data: {
        status: "PROCESSING",
        leaseOwner,
        leaseExpiresAt: leaseUntil,
      },
    });
    if (lock.count === 0) continue;
    claimed += 1;

    const event = await db.notificationEvent.findUnique({ where: { id: cand.id } });
    if (!event || !event.targetEmail) {
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: { status: "PERMANENTLY_FAILED", lastError: "Missing target email address.", leaseOwner: null, leaseExpiresAt: null },
      });
      permanentlyFailed += 1;
      continue;
    }

    const templateKey = (event.templateKey ?? event.eventType) as EmailTemplateKey;
    const tpl = await db.emailTemplate.findUnique({ where: { key: templateKey } });
    if (!tpl) {
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: { status: "PERMANENTLY_FAILED", lastError: `Template '${templateKey}' not found.`, leaseOwner: null, leaseExpiresAt: null },
      });
      permanentlyFailed += 1;
      continue;
    }
    if (!tpl.isEssential && !tpl.isEnabled) {
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: { status: "SKIPPED_DEV", lastError: "Optional template disabled by administrator.", leaseOwner: null, leaseExpiresAt: null },
      });
      skippedDev += 1;
      continue;
    }

    const vars = (event.payloadJson as Record<string, string | number | null | undefined>) ?? {};
    if (templateKey === "ADMIN_PASSWORD_RESET" &&
      (!vars.expiresAt || !Number.isFinite(Date.parse(String(vars.expiresAt))) || Date.parse(String(vars.expiresAt)) <= now.getTime())) {
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: { status: "PERMANENTLY_FAILED", lastError: "Password reset link expired before delivery.", payloadJson: { scrubbed: true }, targetEmail: null, leaseOwner: null, leaseExpiresAt: null },
      });
      permanentlyFailed += 1;
      continue;
    }
    const rendered = renderSafeEmailTemplate(templateKey, tpl.subject, tpl.bodyHtml, vars);
    const result = await sendEmailViaConfiguredTransport(
      { to: event.targetEmail, subject: rendered.subject, html: rendered.html },
      db,
    );

    const nextAttempts = event.attempts + 1;
    if (result.ok) {
      const isDevCapture = result.transportMode === "DEV_CAPTURE";
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: {
          status: isDevCapture ? "SKIPPED_DEV" : "SENT",
          attempts: nextAttempts,
          sentAt: now,
          providerMessageId: result.messageId,
          leaseOwner: null,
          leaseExpiresAt: null,
          lastError: isDevCapture ? "Captured locally in development mode (no real email sent)." : null,
          // Scrub sensitive OTP/token payloads immediately after acceptance!
          payloadJson: event.isSensitive ? { scrubbed: true } : (event.payloadJson as Prisma.InputJsonValue),
          targetEmail: event.isSensitive ? null : event.targetEmail,
        },
      });
      if (isDevCapture) skippedDev += 1;
      else sent += 1;
    } else if (nextAttempts >= event.maxAttempts) {
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: {
          status: "PERMANENTLY_FAILED",
          attempts: nextAttempts,
          leaseOwner: null,
          leaseExpiresAt: null,
          lastError: result.message.slice(0, 480),
          payloadJson: event.isSensitive ? { scrubbed: true } : (event.payloadJson as Prisma.InputJsonValue),
        },
      });
      permanentlyFailed += 1;
    } else {
      const delayMins = RETRY_BACKOFF_MINUTES[Math.min(nextAttempts - 1, RETRY_BACKOFF_MINUTES.length - 1)];
      await db.notificationEvent.update({
        where: { id: cand.id },
        data: {
          status: "RETRY_SCHEDULED",
          attempts: nextAttempts,
          nextAttemptAt: new Date(now.getTime() + delayMins * 60_000),
          leaseOwner: null,
          leaseExpiresAt: null,
          lastError: result.message.slice(0, 480),
        },
      });
      retried += 1;
    }
  }

  return { claimed, sent, skippedDev, retried, permanentlyFailed };
}

export async function listNotificationLogs(
  params: { status?: string; search?: string; limit?: number },
  db: PrismaClient = getPrisma(),
): Promise<NotificationLogDto[]> {
  const rows = await db.notificationEvent.findMany({
    where: {
      ...(params.status && params.status !== "ALL" ? { status: params.status as Prisma.EnumNotificationEventStatusFilter["equals"] } : {}),
      ...(params.search?.trim()
        ? {
            OR: [
              { eventType: { contains: params.search.trim() } },
              { referenceCode: { contains: params.search.trim() } },
              { maskedRecipient: { contains: params.search.trim() } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(params.limit ?? 100, 200)),
  });

  return rows.map((r) => ({
    id: r.id,
    eventKey: r.eventKey,
    eventType: r.eventType,
    templateKey: r.templateKey,
    referenceCode: r.referenceCode,
    maskedRecipient: r.maskedRecipient ?? maskEmailAddress(r.targetEmail),
    status: r.status,
    attempts: r.attempts,
    maxAttempts: r.maxAttempts,
    nextAttemptAt: r.nextAttemptAt ? r.nextAttemptAt.toISOString() : null,
    sentAt: r.sentAt ? r.sentAt.toISOString() : null,
    providerMessageId: r.providerMessageId,
    lastError: r.lastError,
    isSensitive: r.isSensitive,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function retryFailedNotification(
  id: string,
  actor: { admin: AdminProfileDto; correlationId?: string | null },
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | { ok: false; status: number; code: string; message: string }> {
  const row = await db.notificationEvent.findUnique({ where: { id } });
  if (!row) return { ok: false, status: 404, code: "NOT_FOUND", message: "Notification record not found." };
  if (row.isSensitive) {
    return { ok: false, status: 422, code: "SENSITIVE_CANNOT_RETRY", message: "Sensitive OTP or security token emails cannot be manually replayed after scrubbing." };
  }
  await db.notificationEvent.update({
    where: { id },
    data: { status: "PENDING", nextAttemptAt: new Date(), leaseOwner: null, leaseExpiresAt: null },
  });
  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "NOTIFICATION_MANUAL_RETRY",
      targetType: "NotificationEvent",
      targetRef: row.eventKey,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );
  return { ok: true };
}
