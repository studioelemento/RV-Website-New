import { loadEnvFile } from "node:process";
import { randomUUID } from "node:crypto";
import { getPrisma } from "../src/db/client";
import { loadAdminProfile } from "../src/services/admin/permissions";
import { sendCapacitorPush } from "../src/services/mobile/fcm";

async function main() {
  loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.pathname !== "/rvbrothers") throw new Error("Local verification database required");
  const email = process.env.CAPACITOR_TEST_ADMIN_EMAIL;
  if (!email) throw new Error("Specify the administrator who explicitly authorized this device test");
  const mode = process.argv[2] ?? "inspect";
  if (!["inspect", "order-test", "review-test"].includes(mode)) throw new Error("Unknown verification mode");
  const db = getPrisma();
  try {
    const user = await db.adminUser.findUnique({ where: { email }, select: { id: true, status: true } });
    if (!user || user.status !== "ACTIVE") throw new Error("Active administrator required");
    const devices = await db.adminPushDevice.findMany({ where: { adminUserId: user.id, enabled: true, pushToken: { startsWith: "FCM:" }, updatedAt: { gte: new Date(Date.now() - 30 * 60000) } }, take: 3 });
    const valid = [];
    for (const device of devices) {
      const session = await db.adminSession.findUnique({ where: { id: device.sessionId } });
      if (session && session.channel === "MOBILE" && !session.revokedAt && session.expiresAt > new Date() && session.idleExpiresAt > new Date()) valid.push(device);
    }
    console.log(JSON.stringify({ recentRegisteredCapacitorDevices: devices.length, currentlyAuthenticatedDevices: valid.length, automaticWorkerEnabled: process.env.ENABLE_ADMIN_PUSH === "true" }));
    if (mode === "inspect") {
      const latest = await db.adminSession.findFirst({ where: { adminUserId: user.id, channel: "MOBILE" }, orderBy: { createdAt: "desc" }, select: { idleExpiresAt: true, expiresAt: true, revokedAt: true } });
      console.log(JSON.stringify({ latestMobileSessionIdleExpired: !!latest && latest.idleExpiresAt <= new Date(), latestMobileSessionAbsoluteExpired: !!latest && latest.expiresAt <= new Date(), latestMobileSessionRevoked: !!latest?.revokedAt }));
      return;
    }
    if (valid.length !== 1) throw new Error("Exactly one freshly registered authenticated device required; no notification sent");
    const kind = mode === "order-test" ? "orders" : "reviews";
    const profile = await loadAdminProfile(user.id, db);
    if (!profile?.permissions.includes(kind === "orders" ? "orders.read" : "reviews.read")) throw new Error("Record-read permission required");
    const result = await sendCapacitorPush({ token: valid[0].pushToken.slice(4), title: "RV Brothers · notification test", body: kind === "orders" ? "Test order alert only. No order was created." : "Test review alert only. No review was created.", data: { kind, recordId: `capacitor-test-${kind === "orders" ? "order" : "review"}`, eventId: `test_${randomUUID().replaceAll("-", "").slice(0, 20)}` } });
    console.log(JSON.stringify({ testKind: kind, providerAccepted: result.status === "accepted", recipients: 1, genuineRecordsChanged: false }));
    if (result.status !== "accepted") process.exitCode = 1;
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error("Device verification failed; no credentials, account details or device tokens printed."); process.exitCode = 1; });
