import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import type { PrismaClient } from "../src/generated/prisma/client";
import { changeAdminMfa, completeMfaEnrolment, getMfaEnrolmentSetup, loginAdminWithPassword, validateAdminSession } from "../src/services/admin/auth";
import { computeTotpStep, generateTotpForStep, hashAdminPassword } from "../src/security/admin-crypto";

async function main() {
  loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === "/rvbrothers");
  const db = getPrisma();
  const rollback = new Error("ROLLBACK_SYNTHETIC_MFA_TEST");
  const email = `mfa-test-${Date.now()}@preview.rvbrothers.invalid`;
  const password = "SyntheticOnly!Mfa42";
  try {
    await db.$transaction(async (tx) => {
      const serviceDb = new Proxy(tx, { get(target, prop) { if (prop === "$transaction") return async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx); return Reflect.get(target, prop); } }) as unknown as PrismaClient;
      const user = await tx.adminUser.create({ data: { email, fullName: "Synthetic MFA Preference Test", status: "ACTIVE", isPreviewFixture: true, passwordHash: await hashAdminPassword(password) } });
      const now = new Date();
      assert.equal((await loginAdminWithPassword(email, "wrong", null, serviceDb, now)).ok, false);
      const login = await loginAdminWithPassword(email, password, null, serviceDb, now);
      assert(login.ok && login.step === "AUTHENTICATED");
      assert((await validateAdminSession(login.sessionToken, serviceDb, now))?.authenticated);
      assert.equal((await changeAdminMfa(user.id, true, "wrong", "", null, serviceDb, now)).ok, false);
      const enable = await changeAdminMfa(user.id, true, password, "", null, serviceDb, now);
      assert(enable.ok && "challengeToken" in enable);
      assert.equal((await tx.adminUser.findUniqueOrThrow({ where: { id: user.id } })).mfaEnabled, false);
      const setup = await getMfaEnrolmentSetup(enable.challengeToken, serviceDb, now); assert(setup.ok);
      const code = generateTotpForStep(setup.setup.manualKey, computeTotpStep(now.getTime()));
      const enrolled = await completeMfaEnrolment(enable.challengeToken, code, "synthetic-test", null, serviceDb, now); assert(enrolled.ok);
      assert.equal(await validateAdminSession(login.sessionToken, serviceDb, now), null);
      const protectedLogin = await loginAdminWithPassword(email, password, null, serviceDb, now); assert(protectedLogin.ok && protectedLogin.step === "MFA_VERIFICATION_REQUIRED");
      assert.equal((await changeAdminMfa(user.id, false, password, code, null, serviceDb, now)).ok, false);
      assert.equal((await tx.adminUser.findUniqueOrThrow({ where: { id: user.id } })).mfaEnabled, true);
      const later = new Date(now.getTime() + 30000);
      const fresh = generateTotpForStep(setup.setup.manualKey, computeTotpStep(later.getTime()));
      assert((await changeAdminMfa(user.id, false, password, fresh, null, serviceDb, later)).ok);
      assert.equal(await validateAdminSession(enrolled.sessionToken, serviceDb, later), null);
      assert.equal(await tx.adminMfaCredential.count({ where: { adminUserId: user.id } }), 0);
      assert.equal(await tx.adminMfaRecoveryCode.count({ where: { adminUserId: user.id } }), 0);
      const passwordOnly = await loginAdminWithPassword(email, password, null, serviceDb, later); assert(passwordOnly.ok && passwordOnly.step === "AUTHENTICATED");
      throw rollback;
    }, { timeout: 60000 });
  } catch (error) { if (error !== rollback) throw error; assert.equal(await db.adminUser.count({ where: { email } }), 0); }
  finally { await db.$disconnect(); }
  console.log("PASS: OFF password login/session, bad-password rejection, ON enrolment/verification, session revocation, replay rejection, verified OFF and credential cleanup. Synthetic transaction rolled back; genuine accounts unchanged.");
}
main().catch(() => { console.error("MFA preference verification failed; no credentials printed."); process.exitCode = 1; });
