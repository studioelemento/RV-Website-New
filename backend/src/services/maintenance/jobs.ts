import "server-only";
import { randomUUID } from "node:crypto";
import type { ScheduledJobStatusDto } from "@shared/phase10b";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { cleanupExpiredRateLimits } from "@/security/persistent-rate-limit";
import { runExpiryAndPrivacyCleanup } from "@/services/maintenance/cleanup";
import { processNotificationDeliveryBatch } from "@/services/notifications/delivery";
import { cleanupExpiredTrackingTokens } from "@/services/orders/tracking";
import { publishDueScheduledArticles } from "@/services/admin/articles";
import { processAdminPush } from "@/services/mobile/push";

export const SCHEDULED_JOB_DEFINITIONS = [
  { jobName: "process-admin-push", label: "Android Admin Push", recommendedSchedule: "* * * * *", description: "Dispatches permission-filtered admin alerts and checks provider receipts." },
  {
    jobName: "expire-reservations",
    label: "Expire Stock Reservations",
    recommendedSchedule: "*/5 * * * *",
    description: "Releases overdue PENDING_PAYMENT stock reservations and unused coupon holds.",
  },
  {
    jobName: "reconcile-payments-webhooks",
    label: "Recover Unprocessed Webhooks",
    recommendedSchedule: "*/5 * * * *",
    description: "Identifies stale RECEIVED or FAILED verified Razorpay webhook receipts for attention.",
  },
  {
    jobName: "reconcile-refunds",
    label: "Refund Deadline Reconciliation",
    recommendedSchedule: "0 */2 * * *",
    description: "Monitors approved refunds approaching or exceeding the 5-business-day initiation deadline.",
  },
  {
    jobName: "process-notifications",
    label: "Process Email Notification Queue",
    recommendedSchedule: "*/2 * * * *",
    description: "Claims pending/retry NotificationEvent rows and delivers via configured SMTP transport.",
  },
  {
    jobName: "cleanup-tracking-tokens",
    label: "Cleanup Tracking OTPs & Links",
    recommendedSchedule: "15 * * * *",
    description: "Removes expired, consumed, or revoked order-tracking OTPs and access link tokens.",
  },
  {
    jobName: "cleanup-rate-limits",
    label: "Cleanup Persistent Rate Limits",
    recommendedSchedule: "30 * * * *",
    description: "Purges expired database rate-limit bucket rows.",
  },
  {
    jobName: "cleanup-carts-and-privacy",
    label: "Cart, Draft & Enquiry Privacy Cleanup",
    recommendedSchedule: "0 2 * * *",
    description: "Expires old carts/checkout drafts, scrubs draft PII, and anonymizes 24-month closed enquiries.",
  },
  {
    jobName: "cleanup-admin-challenges",
    label: "Cleanup Admin Auth Challenges",
    recommendedSchedule: "45 * * * *",
    description: "Removes expired admin MFA challenges and single-use password-reset/activation tokens.",
  },
  {
    jobName: "publish-scheduled-articles",
    label: "Publish Scheduled Insights",
    recommendedSchedule: "*/5 * * * *",
    description: "Automatically publishes draft Insights articles whose scheduledAt timestamp has passed.",
  },
] as const;

export type ScheduledJobName = (typeof SCHEDULED_JOB_DEFINITIONS)[number]["jobName"];

/**
 * Executes a finite, Hostinger Cron-compatible scheduled job protected by a database-backed
 * mutual-exclusion lock (`ScheduledJobLock`) and logged in `ScheduledJobRun`.
 * Never uses setInterval, Redis, Docker, or MySQL Event Scheduler.
 */
export async function runScheduledJob(
  jobName: ScheduledJobName,
  db: PrismaClient = getPrisma(),
  now = new Date(),
  leaseSeconds = 300,
): Promise<{ ok: boolean; status: "SUCCEEDED" | "FAILED" | "SKIPPED_LOCKED"; summary: Record<string, unknown>; error?: string }> {
  const lockOwner = `cron-${randomUUID().slice(0, 12)}`;
  const lockedUntil = new Date(now.getTime() + leaseSeconds * 1000);

  // Atomic mutual-exclusion lease acquisition
  let acquired = false;
  try {
    await db.scheduledJobLock.create({
      data: { jobName, lockedBy: lockOwner, lockedUntil },
    });
    acquired = true;
  } catch {
    const reclaimed = await db.scheduledJobLock.updateMany({
      where: { jobName, lockedUntil: { lte: now } },
      data: { lockedBy: lockOwner, lockedUntil },
    });
    acquired = reclaimed.count > 0;
  }

  if (!acquired) {
    await db.scheduledJobRun.create({
      data: { jobName, status: "SKIPPED_LOCKED", startedAt: now, finishedAt: now, durationMs: 0, summaryJson: { reason: "Lock held by overlapping run" } },
    });
    return { ok: true, status: "SKIPPED_LOCKED", summary: { reason: "Lock held by overlapping run" } };
  }

  const runRow = await db.scheduledJobRun.create({
    data: { jobName, status: "RUNNING", startedAt: now },
    select: { id: true },
  });
  const startMs = Date.now();

  try {
    let summary: Record<string, unknown> = {};
    switch (jobName) {
      case "expire-reservations": {
        const res = await runExpiryAndPrivacyCleanup(db, now, 200);
        summary = { scanned: res.scannedOverdueOrders, expired: res.expiredOrderCount, released: res.releasedReservationCount };
        break;
      }
      case "reconcile-payments-webhooks": {
        const staleCutoff = new Date(now.getTime() - 60_000);
        const [staleReceived, exceptions] = await Promise.all([
          db.paymentWebhookEvent.count({ where: { processingStatus: "RECEIVED", receivedAt: { lte: staleCutoff } } }),
          db.paymentWebhookEvent.count({ where: { processingStatus: { in: ["FAILED", "EXCEPTION"] } } }),
        ]);
        summary = { staleReceived, unresolvedExceptions: exceptions };
        break;
      }
      case "reconcile-refunds": {
        const [awaiting, processing, overdue] = await Promise.all([
          db.orderRefund.count({ where: { status: { in: ["APPROVED", "AWAITING_INITIATION"] } } }),
          db.orderRefund.count({ where: { status: "PROCESSING" } }),
          db.orderRefund.count({ where: { status: { in: ["APPROVED", "AWAITING_INITIATION"] }, initiationDeadlineAt: { lte: now } } }),
        ]);
        summary = { awaitingInitiation: awaiting, processing, overdueDeadline: overdue };
        break;
      }
      case "process-admin-push": {
        summary = await processAdminPush(db, now);
        break;
      }
      case "process-notifications": {
        summary = await processNotificationDeliveryBatch(db, now, 25);
        break;
      }
      case "cleanup-tracking-tokens": {
        summary = await cleanupExpiredTrackingTokens(db, now);
        break;
      }
      case "cleanup-rate-limits": {
        summary = await cleanupExpiredRateLimits(db, now);
        break;
      }
      case "cleanup-carts-and-privacy": {
        const res = await runExpiryAndPrivacyCleanup(db, now, 200);
        summary = {
          scrubbedDrafts: res.scrubbedDraftCount,
          expiredCarts: res.expiredCartCount,
          expiredIntents: res.expiredBuyNowIntentCount,
          anonymizedEnquiries: res.anonymizedEnquiryCount,
        };
        break;
      }
      case "cleanup-admin-challenges": {
        const [challenges, tokens] = await Promise.all([
          db.adminAuthChallenge.deleteMany({ where: { OR: [{ expiresAt: { lte: now } }, { consumedAt: { not: null } }] } }),
          db.adminActionToken.deleteMany({ where: { OR: [{ expiresAt: { lte: now } }, { consumedAt: { not: null } }] } }),
        ]);
        summary = { deletedChallenges: challenges.count, deletedActionTokens: tokens.count };
        break;
      }
      case "publish-scheduled-articles": {
        summary = await publishDueScheduledArticles(db, now);
        break;
      }
    }

    const durationMs = Date.now() - startMs;
    await db.scheduledJobRun.update({
      where: { id: runRow.id },
      data: { status: "SUCCEEDED", finishedAt: new Date(), durationMs, summaryJson: summary as Prisma.InputJsonValue },
    });
    return { ok: true, status: "SUCCEEDED", summary };
  } catch (err) {
    const durationMs = Date.now() - startMs;
    const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
    const msg = /^P\d{4}$/.test(code) ? code : "Scheduled job failed. Check the backend configuration.";
    await db.scheduledJobRun.update({
      where: { id: runRow.id },
      data: { status: "FAILED", finishedAt: new Date(), durationMs, errorMessage: msg },
    });
    return { ok: false, status: "FAILED", summary: {}, error: msg };
  } finally {
    await db.scheduledJobLock.deleteMany({ where: { jobName, lockedBy: lockOwner } }).catch(() => {});
  }
}

export async function getScheduledJobsStatusDto(
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<ScheduledJobStatusDto[]> {
  const [locks, runs] = await Promise.all([
    db.scheduledJobLock.findMany(),
    db.scheduledJobRun.findMany({ orderBy: { startedAt: "desc" }, take: 200 }),
  ]);
  const lockMap = new Map(locks.map((l) => [l.jobName, l]));
  const lastRunMap = new Map<string, (typeof runs)[number]>();
  for (const r of runs) {
    if (!lastRunMap.has(r.jobName)) lastRunMap.set(r.jobName, r);
  }

  return SCHEDULED_JOB_DEFINITIONS.map((def) => {
    const lock = lockMap.get(def.jobName);
    const activeLock = Boolean(lock && lock.lockedUntil > now);
    const last = lastRunMap.get(def.jobName);
    return {
      jobName: def.jobName,
      label: def.label,
      recommendedSchedule: def.recommendedSchedule,
      description: def.description,
      currentlyLocked: activeLock,
      lockedUntil: activeLock ? lock!.lockedUntil.toISOString() : null,
      lastRun: last
        ? {
            id: last.id,
            status: last.status,
            startedAt: last.startedAt.toISOString(),
            finishedAt: last.finishedAt ? last.finishedAt.toISOString() : null,
            durationMs: last.durationMs,
            summaryJson: (last.summaryJson as Record<string, unknown> | null) ?? null,
            errorMessage: last.errorMessage,
          }
        : null,
    };
  });
}
