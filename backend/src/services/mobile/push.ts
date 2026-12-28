import "server-only";
import { getPrisma } from "@/db/client";
import type { PrismaClient } from "@/generated/prisma/client";
import { loadAdminProfile } from "@/services/admin/permissions";
import { mobileReadPermissions, type MobileSection } from "@shared/mobile-admin";
import { sendCapacitorPush, type FcmSender } from "./fcm";

type PushTicket = { status: "ok" | "error"; id?: string; details?: { error?: string } };
const labels: Record<string, string> = { orders: "New confirmed order", reviews: "New review awaiting moderation", enquiries: "New customer enquiry" };
async function expoPost(path: "send" | "getReceipts", data: unknown, transport: typeof fetch) {
  const response = await transport(`https://exp.host/--/api/v2/push/${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", ...(process.env.EXPO_PUSH_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_PUSH_ACCESS_TOKEN}` } : {}) },
    body: JSON.stringify(data), signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("PUSH_PROVIDER_UNAVAILABLE");
  return await response.json() as { data?: PushTicket[] | Record<string, PushTicket> };
}

/** Finite scheduled job; no customer details or secrets enter push payloads/logs. */
export async function processAdminPush(db: PrismaClient = getPrisma(), now = new Date(), transport: typeof fetch = fetch, fcmSender: FcmSender = sendCapacitorPush) {
  if (process.env.ENABLE_ADMIN_PUSH !== "true") return { disabled: true, accepted: 0, retried: 0, receipts: 0 };
  const events = await db.adminMobileEvent.findMany({ where: { expandedAt: null }, orderBy: { createdAt: "asc" }, take: 50 });
  for (const event of events) {
    await db.$transaction(async (tx) => {
      const claim = await tx.adminMobileEvent.updateMany({ where: { id: event.id, expandedAt: null }, data: { expandedAt: now } });
      if (!claim.count) return;
      // Do not backfill old alerts to newly installed devices.
      const devices = await tx.adminPushDevice.findMany({ where: { enabled: true, createdAt: { lte: event.createdAt } }, select: { id: true, sessionId: true } });
      if (devices.length) await tx.adminPushDelivery.createMany({ data: devices.map(device => ({ eventId: event.id, deviceId: device.id, sessionId: device.sessionId })), skipDuplicates: true });
    });
  }
  const candidates = await db.adminPushDelivery.findMany({ where: { OR: [{ status: { in: ["PENDING", "RETRY"] }, nextAttemptAt: { lte: now } }, { status: "PROCESSING", leaseUntil: { lte: now } }] }, orderBy: { createdAt: "asc" }, take: 20, include: { event: true } });
  let accepted = 0; let retried = 0; let receipts = 0;
  for (const row of candidates) {
    const claim = await db.adminPushDelivery.updateMany({ where: { id: row.id, OR: [{ status: { in: ["PENDING", "RETRY"] } }, { status: "PROCESSING", leaseUntil: { lte: now } }] }, data: { status: "PROCESSING", leaseUntil: new Date(now.getTime() + 120000) } });
    if (!claim.count) continue;
    const device = await db.adminPushDevice.findUnique({ where: { id: row.deviceId } });
    const session = device ? await db.adminSession.findUnique({ where: { id: device.sessionId } }) : null;
    const profile = device ? await loadAdminProfile(device.adminUserId, db) : null;
    const permission = mobileReadPermissions[row.event.kind as MobileSection];
    if (!device?.enabled || device.sessionId !== row.sessionId || !session || session.channel !== "MOBILE" || session.revokedAt || profile?.status !== "ACTIVE" || !permission || !profile.permissions.includes(permission) || row.event.createdAt.getTime() < now.getTime() - 86400000) {
      await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: "SKIPPED", leaseUntil: null, lastError: "Inactive subscription, expired event or insufficient permission" } });
      continue;
    }
    try {
      if (device.pushToken.startsWith("FCM:")) {
        if (process.env.ENABLE_ADMIN_FCM_PUSH !== "true") throw new Error("FCM_DISABLED");
        const ticket = await fcmSender({ token: device.pushToken.slice(4), title: "RV Brothers", body: labels[row.event.kind] ?? "New admin activity", data: { kind: row.event.kind, recordId: row.event.recordId, eventId: row.event.id } });
        if (ticket.status === "unregistered") {
          await db.adminPushDevice.updateMany({ where: { id: device.id, sessionId: row.sessionId }, data: { enabled: false } });
          await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: "FAILED", leaseUntil: null, lastError: "DeviceNotRegistered" } });
        } else {
          // FCM acknowledges submission; unlike Expo it has no polling receipt endpoint.
          await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: "PROVIDER_ACCEPTED", attempts: { increment: 1 }, ticketId: null, leaseUntil: null, lastError: null } });
          accepted++;
        }
        continue;
      }
      const payload = await expoPost("send", [{ to: device.pushToken, title: "RV Brothers", body: labels[row.event.kind] ?? "New admin activity", sound: "default", channelId: "admin-activity", ttl: 3600, data: { kind: row.event.kind, recordId: row.event.recordId, eventId: row.event.id } }], transport);
      const ticket = Array.isArray(payload.data) ? payload.data[0] : undefined;
      if (ticket?.status === "error" && ticket.details?.error === "DeviceNotRegistered") {
        await db.adminPushDevice.updateMany({ where: { id: device.id, sessionId: row.sessionId }, data: { enabled: false } });
        await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: "FAILED", leaseUntil: null, lastError: "DeviceNotRegistered" } });
      } else if (ticket?.status === "ok" && ticket.id) {
        await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: "ACCEPTED", attempts: { increment: 1 }, ticketId: ticket.id, leaseUntil: null, nextAttemptAt: new Date(now.getTime() + 15 * 60000) } });
        accepted++;
      } else throw new Error("PUSH_TICKET_REJECTED");
    } catch {
      const attempts = row.attempts + 1;
      await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: attempts >= 5 ? "FAILED" : "RETRY", attempts, leaseUntil: null, nextAttemptAt: new Date(now.getTime() + Math.min(60, 2 ** attempts) * 60000), lastError: "Push submission unavailable; delivery not confirmed" } });
      retried++;
    }
  }
  const awaiting = await db.adminPushDelivery.findMany({ where: { status: "ACCEPTED", nextAttemptAt: { lte: now }, ticketId: { not: null } }, take: 100 });
  if (awaiting.length) {
    const result = await expoPost("getReceipts", { ids: awaiting.map(row => row.ticketId) }, transport);
    const data = !Array.isArray(result.data) ? result.data : undefined;
    for (const row of awaiting) {
      const receipt = data?.[row.ticketId!];
      if (!receipt && row.updatedAt.getTime() > now.getTime() - 24 * 3600000) continue;
      const error = receipt?.details?.error;
      if (error === "DeviceNotRegistered") await db.adminPushDevice.updateMany({ where: { id: row.deviceId, sessionId: row.sessionId }, data: { enabled: false } });
      await db.adminPushDelivery.update({ where: { id: row.id }, data: { status: receipt?.status === "ok" ? "PROVIDER_CONFIRMED" : "FAILED", lastError: receipt?.status === "ok" ? null : error ?? "Receipt unavailable after 24 hours" } });
      receipts++;
    }
  }
  return { disabled: false, accepted, retried, receipts };
}
