import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import type { PrismaClient } from "../src/generated/prisma/client";
import { mobilePermissionFor, parseMobileTarget } from "../../shared/mobile-admin";
import { hashAdminPassword, encryptMfaSecret, generateBase32Secret, generateTotpForStep, computeTotpStep } from "../src/security/admin-crypto";
import { loginAdminWithPassword, validateAdminSession, verifyMfaChallenge } from "../src/services/admin/auth";
import { recordMobileEvent } from "../src/services/mobile/events";
import { handleMobileRequest } from "../src/services/mobile/api";
import { processAdminPush } from "../src/services/mobile/push";
import { fcmMessage, type FcmSender } from "../src/services/mobile/fcm";
import { renderSafeEmailTemplate, DEFAULT_EMAIL_TEMPLATES } from "../src/services/notifications/templates";

async function main() {
  const originalEnvironment = process.env.NODE_ENV;
  const originalMobileFlag = process.env.ENABLE_MOBILE_ADMIN;
  try {
    Object.assign(process.env, { NODE_ENV: "production", ENABLE_MOBILE_ADMIN: "false" });
    assert.equal((await handleMobileRequest(new Request("https://api.example.invalid/api/v1/mobile/admin/session"), ["session"])).status, 404);
    Object.assign(process.env, { ENABLE_MOBILE_ADMIN: "true" });
    assert.equal((await handleMobileRequest(new Request("https://api.example.invalid/api/v1/mobile/admin/session", { headers: { Origin: "https://example.invalid" } }), ["session"])).status, 403);
  } finally {
    if (originalEnvironment === undefined) Reflect.deleteProperty(process.env, "NODE_ENV"); else Object.assign(process.env, { NODE_ENV: originalEnvironment });
    if (originalMobileFlag === undefined) delete process.env.ENABLE_MOBILE_ADMIN; else process.env.ENABLE_MOBILE_ADMIN = originalMobileFlag;
  }
  assert.equal(mobilePermissionFor("POST", ["products", "product", "stock"]), "inventory.adjust");
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    for (const path of [["products"], ["products", "id"], ["products", "id", "price"], ["settings"], ["administrators"]]) assert.equal(mobilePermissionFor(method, path), null);
  }
  assert.equal(parseMobileTarget({ kind: "settings", recordId: "id" }), null);
  assert.equal(parseMobileTarget({ kind: "orders", recordId: "https://evil.invalid" }), null);
  assert.deepEqual(parseMobileTarget({ kind: "orders", recordId: "order123" }), { section: "orders", id: "order123" });
  const template = DEFAULT_EMAIL_TEMPLATES.find(item => item.key === "ENQUIRY_REPLY")!;
  assert(!renderSafeEmailTemplate(template.key, template.subject, template.bodyHtml, { reference: "reference", message: "<script>alert(1)</script>" }).html.includes("<script>"));
  loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/rvbrothers");
  const db = getPrisma(); const rollback = new Error("ROLLBACK_MOBILE_TEST");
  const email = `mobile-${Date.now()}@preview.rvbrothers.invalid`;
  const originalFlag = process.env.ENABLE_ADMIN_PUSH;
  const originalFcmFlag = process.env.ENABLE_ADMIN_FCM_PUSH;
  try {
    await db.$transaction(async tx => {
      const nested = new Proxy(tx, { get(target, prop) { if (prop === "$transaction") return async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx); return Reflect.get(target, prop); } }) as unknown as PrismaClient;
      const password = "SyntheticMobileOnly!42";
      const user = await tx.adminUser.create({ data: { email, fullName: "Mobile Synthetic Test", status: "ACTIVE", isPreviewFixture: true, passwordHash: await hashAdminPassword(password) } });
      const now = new Date();
      const mobile = await loginAdminWithPassword(email, password, null, nested, now, "MOBILE"); assert(mobile.ok && mobile.step === "AUTHENTICATED");
      assert.equal(await validateAdminSession(mobile.sessionToken, nested, now), null);
      assert((await validateAdminSession(mobile.sessionToken, nested, now, "MOBILE"))?.authenticated);
      const web = await loginAdminWithPassword(email, password, null, nested, now); assert(web.ok && web.step === "AUTHENTICATED");
      assert.equal(await validateAdminSession(web.sessionToken, nested, now, "MOBILE"), null);
      await tx.adminUserRole.create({ data: { adminUserId: user.id, roleId: (await tx.adminRole.findUniqueOrThrow({ where: { key: "SUPER_ADMIN" } })).id } });
      await tx.adminPushDevice.create({ data: { adminUserId: user.id, sessionId: mobile.state.session.id, pushToken: "ExpoPushToken[synthetic_not_real]" } });
      const eventKey = `synthetic:${user.id}`;
      await recordMobileEvent(nested, "orders", user.id, eventKey); await recordMobileEvent(nested, "orders", user.id, eventKey);
      assert.equal(await tx.adminMobileEvent.count({ where: { eventKey } }), 1);
      const event = await tx.adminMobileEvent.findUniqueOrThrow({ where: { eventKey } });
      // Limit the synthetic worker to this transaction's event and deliveries.
      const eventDb = new Proxy(nested, { get(target, prop) {
        if (prop === "adminMobileEvent") return { ...tx.adminMobileEvent, findMany: () => tx.adminMobileEvent.findMany({ where: { id: event.id, expandedAt: null } }) };
        if (prop === "adminPushDelivery") return { ...tx.adminPushDelivery, findMany: (args: { where: object }) => tx.adminPushDelivery.findMany({ ...args, where: { ...args.where, eventId: event.id }, include: { event: true } }) };
        return Reflect.get(target, prop);
      } }) as PrismaClient;
      process.env.ENABLE_ADMIN_PUSH = "true";
      let sends = 0;
      const transport = (async (_input: unknown, init?: RequestInit) => {
        const serialized = String(init?.body);
        assert(!serialized.includes(email)); assert(!serialized.includes(password));
        assert(!serialized.includes(mobile.sessionToken));
        sends++;
        return new Response(JSON.stringify({ data: [{ status: "ok", id: "synthetic-ticket" }] }), { status: 200 });
      }) as typeof fetch;
      const sent = await processAdminPush(eventDb, new Date(Date.now() + 1000), transport);
      assert.equal(sent.accepted, 1); assert.equal(sends, 1);
      const fcmDevice = await tx.adminPushDevice.create({ data: { adminUserId: user.id, sessionId: mobile.state.session.id, pushToken: `FCM:${"synthetic_".repeat(5)}`, createdAt: new Date(now.getTime() - 1000) } });
      await tx.adminPushDelivery.create({ data: { deviceId: fcmDevice.id, sessionId: mobile.state.session.id, eventId: event.id } });
      process.env.ENABLE_ADMIN_FCM_PUSH = "true";
      let fcmSends = 0;
      const fcmSender: FcmSender = async notice => {
        const payload = fcmMessage(notice);
        assert.equal(payload.android.restricted_package_name, "com.rvbrothers.admin.capacitor");
        assert.equal(payload.android.notification.channel_id, "admin-activity");
        assert.equal(payload.data.recordId, user.id);
        assert(!JSON.stringify(payload).includes(email));
        assert(!JSON.stringify(payload).includes(mobile.sessionToken));
        assert(!JSON.stringify(payload).includes(password));
        fcmSends++;
        return { status: "accepted", id: "synthetic-fcm-ack" };
      };
      assert.equal((await processAdminPush(eventDb, new Date(Date.now() + 1200), transport, fcmSender)).accepted, 1);
      assert.equal(fcmSends, 1); assert.equal(sends, 1);
      assert.equal((await tx.adminPushDelivery.findFirstOrThrow({ where: { deviceId: fcmDevice.id } })).status, "PROVIDER_ACCEPTED");
      await tx.adminPushDelivery.updateMany({ where: { deviceId: fcmDevice.id }, data: { status: "PENDING" } });
      await processAdminPush(eventDb, new Date(Date.now() + 1500), transport, async () => ({ status: "unregistered" }));
      assert.equal((await tx.adminPushDevice.findUniqueOrThrow({ where: { id: fcmDevice.id } })).enabled, false);
      await tx.adminPushDelivery.updateMany({ where: { eventId: event.id }, data: { status: "PENDING" } });
      await tx.adminSession.update({ where: { id: mobile.state.session.id }, data: { revokedAt: new Date() } });
      await processAdminPush(eventDb, new Date(Date.now() + 2000), transport); assert.equal(sends, 1);
      const secret = generateBase32Secret();
      await tx.adminUser.update({ where: { id: user.id }, data: { mfaEnabled: true } });
      await tx.adminMfaCredential.create({ data: { adminUserId: user.id, ...encryptMfaSecret(secret), verifiedAt: now } });
      const challenge = await loginAdminWithPassword(email, password, null, nested, now, "MOBILE"); assert(challenge.ok && challenge.step === "MFA_VERIFICATION_REQUIRED");
      const code = generateTotpForStep(secret, computeTotpStep(now.getTime()));
      assert.equal((await verifyMfaChallenge(challenge.challengeToken, code, false, null, null, nested, now)).ok, false);
      const verified = await verifyMfaChallenge(challenge.challengeToken, code, false, null, null, nested, now, "MOBILE"); assert(verified.ok);
      assert.equal(await validateAdminSession(verified.sessionToken, nested, now), null);
      throw rollback;
    }, { timeout: 60000 });
  } catch (error) { if (error !== rollback) throw error; assert.equal(await db.adminUser.count({ where: { email } }), 0); }
  finally { if (originalFlag === undefined) delete process.env.ENABLE_ADMIN_PUSH; else process.env.ENABLE_ADMIN_PUSH = originalFlag; if (originalFcmFlag === undefined) delete process.env.ENABLE_ADMIN_FCM_PUSH; else process.env.ENABLE_ADMIN_FCM_PUSH = originalFcmFlag; await db.$disconnect(); }
  console.log("PASS: mobile allowlist, safe deep links, escaped enquiry reply, WEB/MOBILE session and MFA isolation, event idempotency, generic push payload and logout revocation. All synthetic writes rolled back; no external push sent.");
}
main().catch(() => { console.error("Mobile verification failed; no credentials printed."); process.exitCode = 1; });
