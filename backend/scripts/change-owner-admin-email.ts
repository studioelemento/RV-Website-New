import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { recordAdminAuditEvent } from "../src/services/admin/audit";

const previousEmail = "se.studioelemento@gmail.com";
const targetEmail = "services.rvgroup@gmail.com";
async function main() {
  loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/rvbrothers", "Local development database required");
  const db = getPrisma();
  try {
    if (!process.argv.includes("--apply")) {
      const user = await db.adminUser.findUnique({ where: { email: previousEmail }, select: { email: true, fullName: true, status: true } });
      console.log(JSON.stringify({ mode: "read-only", account: user, targetEmail }));
      return;
    }
    const result = await db.$transaction(async (tx) => {
      const before = await tx.adminUser.findUnique({ where: { email: previousEmail }, include: { roles: true, mfaCredential: true, recoveryCodes: true } });
      const existing = await tx.adminUser.findUnique({ where: { email: targetEmail } });
      if (!before && existing) return { alreadyUpdated: true, email: existing.email };
      assert(before && before.status === "ACTIVE" && !before.isPreviewFixture, "Expected active owner account required");
      assert(!existing, "Target email already belongs to another administrator");
      const now = new Date();
      const changed = await tx.adminUser.updateMany({ where: { id: before.id, email: previousEmail }, data: { email: targetEmail, emailVerifiedAt: null } });
      assert.equal(changed.count, 1);
      await tx.adminSession.updateMany({ where: { adminUserId: before.id, revokedAt: null }, data: { revokedAt: now, revocationReason: "OWNER_EMAIL_CHANGED" } });
      await tx.adminAuthChallenge.updateMany({ where: { adminUserId: before.id, consumedAt: null }, data: { consumedAt: now } });
      await tx.adminActionToken.updateMany({ where: { adminUserId: before.id, consumedAt: null }, data: { consumedAt: now } });
      await recordAdminAuditEvent({ adminUserId: before.id, actorEmail: targetEmail, eventType: "ADMIN_EMAIL_CHANGED_BY_OWNER_REQUEST", outcome: "SUCCESS", targetType: "AdminUser", targetRef: before.id, metadata: { previousEmail, newEmail: targetEmail, source: "Owner-authorized local maintenance" } }, tx);
      const after = await tx.adminUser.findUniqueOrThrow({ where: { id: before.id }, include: { roles: true, mfaCredential: true, recoveryCodes: true } });
      assert.equal(after.email, targetEmail);
      assert.equal(after.passwordHash, before.passwordHash);
      assert.equal(after.mfaEnabled, before.mfaEnabled);
      assert.deepEqual(after.roles, before.roles);
      assert.deepEqual(after.mfaCredential, before.mfaCredential);
      assert.deepEqual(after.recoveryCodes, before.recoveryCodes);
      return { email: after.email, status: after.status, passwordPreserved: true, rolesPreserved: true, mfaPreserved: true, sessionsRevoked: true };
    });
    assert.equal(await db.adminUser.count({ where: { email: previousEmail } }), 0);
    assert.equal(await db.adminUser.count({ where: { email: targetEmail } }), 1);
    console.log(JSON.stringify(result));
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error("Administrator email change failed; no credentials printed."); process.exitCode = 1; });
