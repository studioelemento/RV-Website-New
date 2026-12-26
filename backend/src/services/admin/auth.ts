import "server-only";
import {
  adminSecurityDefaults,
  normalizeAdminEmail,
  validateAdminPasswordStrength,
  type AdminLoginResponseDto,
  type AdminMfaSetupDto,
  type AdminSessionStateDto,
} from "@shared/admin";
import { getPrisma } from "@/db/client";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  adminAbsoluteTimeoutMs,
  adminIdleTimeoutMs,
  isAdminMfaRequired,
} from "@/security/admin-config";
import {
  buildTotpUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateBase32Secret,
  generateOpaqueAdminToken,
  generateRecoveryCodes,
  hashAdminPassword,
  hashAdminToken,
  hashRecoveryCode,
  verifyAdminPassword,
  verifyTotpCode,
} from "@/security/admin-crypto";
import { recordAdminAuditEvent } from "./audit";
import { loadAdminProfile, seedRbacCatalogue } from "./permissions";

const ISSUER_NAME = "RV Brothers Admin";

export async function loginAdminWithPassword(
  rawEmail: string,
  password: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
  userAgentSummary: string | null = null,
): Promise<
  | { ok: true; step: "AUTHENTICATED"; sessionToken: string; state: AdminSessionStateDto }
  | { ok: true; step: "MFA_ENROLMENT_REQUIRED" | "MFA_VERIFICATION_REQUIRED"; challengeToken: string; challengeExpiresAt: string }
  | { ok: false; code: "INVALID_CREDENTIALS" | "ACCOUNT_LOCKED" | "ACCOUNT_INACTIVE"; message: string }
> {
  const email = normalizeAdminEmail(rawEmail);
  const user = await db.adminUser.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      status: true,
      passwordHash: true,
      mfaEnabled: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });

  if (!user || !user.passwordHash) {
    await recordAdminAuditEvent(
      {
        actorEmail: email,
        eventType: "ADMIN_LOGIN_FAILED",
        outcome: "FAILURE",
        correlationId,
        metadata: { reason: "unknown_or_unset_password" },
      },
      db,
    );
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email address or password.",
    };
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    await recordAdminAuditEvent(
      {
        adminUserId: user.id,
        actorEmail: user.email,
        eventType: "ADMIN_LOGIN_BLOCKED_LOCKED",
        outcome: "DENIED",
        correlationId,
      },
      db,
    );
    return {
      ok: false,
      code: "ACCOUNT_LOCKED",
      message: "Sign-in is temporarily locked after multiple failed attempts. Try again later.",
    };
  }

  const passwordValid = await verifyAdminPassword(password, user.passwordHash);
  if (!passwordValid) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const lockUntil =
      nextAttempts >= adminSecurityDefaults.maxFailedLoginAttempts
        ? new Date(now.getTime() + adminSecurityDefaults.loginLockMinutes * 60_000)
        : null;

    await db.adminUser.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: nextAttempts,
        lockedUntil: lockUntil,
      },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: user.id,
        actorEmail: user.email,
        eventType: "ADMIN_LOGIN_FAILED",
        outcome: "FAILURE",
        correlationId,
        metadata: { failedAttempts: nextAttempts, locked: Boolean(lockUntil) },
      },
      db,
    );
    return {
      ok: false,
      code: "INVALID_CREDENTIALS",
      message: "Invalid email address or password.",
    };
  }

  if (user.status !== "ACTIVE") {
    await recordAdminAuditEvent(
      {
        adminUserId: user.id,
        actorEmail: user.email,
        eventType: "ADMIN_LOGIN_BLOCKED_STATUS",
        outcome: "DENIED",
        correlationId,
        metadata: { status: user.status },
      },
      db,
    );
    return {
      ok: false,
      code: "ACCOUNT_INACTIVE",
      message: "This administrator account is not currently active.",
    };
  }

  if (!isAdminMfaRequired()) {
    const rotated = await db.$transaction(async (tx) => {
      await tx.adminUser.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now },
      });
      const session = await createRotatedAdminSession(tx, user.id, userAgentSummary, now);
      await recordAdminAuditEvent(
        {
          adminUserId: user.id,
          actorEmail: user.email,
          eventType: "ADMIN_LOGIN_PASSWORD_ONLY",
          outcome: "SUCCESS",
          correlationId,
        },
        tx,
      );
      return session;
    });

    return {
      ok: true,
      step: "AUTHENTICATED",
      sessionToken: rotated.sessionToken,
      state: rotated.state,
    };
  }

  const challengeToken = generateOpaqueAdminToken();
  const challengeExpiresAt = new Date(
    now.getTime() + adminSecurityDefaults.mfaChallengeMinutes * 60_000,
  );
  const purpose = user.mfaEnabled ? "MFA_VERIFICATION" : "MFA_ENROLMENT";

  await db.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    await tx.adminAuthChallenge.create({
      data: {
        adminUserId: user.id,
        tokenHash: hashAdminToken(challengeToken),
        purpose,
        expiresAt: challengeExpiresAt,
      },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: user.id,
        actorEmail: user.email,
        eventType: "ADMIN_PASSWORD_VERIFIED_MFA_CHALLENGE_ISSUED",
        outcome: "SUCCESS",
        correlationId,
        metadata: { purpose },
      },
      tx,
    );
  });

  return {
    ok: true,
    challengeToken,
    step: user.mfaEnabled ? "MFA_VERIFICATION_REQUIRED" : "MFA_ENROLMENT_REQUIRED",
    challengeExpiresAt: challengeExpiresAt.toISOString(),
  };
}

export async function getMfaEnrolmentSetup(
  challengeToken: string,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; setup: AdminMfaSetupDto } | { ok: false; message: string }> {
  const challenge = await db.adminAuthChallenge.findUnique({
    where: { tokenHash: hashAdminToken(challengeToken) },
    include: {
      adminUser: {
        include: { mfaCredential: true },
      },
    },
  });

  if (
    !challenge
    || challenge.purpose !== "MFA_ENROLMENT"
    || challenge.consumedAt !== null
    || challenge.expiresAt <= now
    || challenge.adminUser.status !== "ACTIVE"
    || challenge.adminUser.mfaEnabled
  ) {
    return { ok: false, message: "MFA enrolment challenge is missing or expired. Sign in again." };
  }

  let secretBase32: string;
  const existing = challenge.adminUser.mfaCredential;
  if (existing && existing.verifiedAt === null) {
    secretBase32 = decryptMfaSecret(
      existing.encryptedSecret,
      existing.encryptionIv,
      existing.encryptionTag,
    );
  } else {
    secretBase32 = generateBase32Secret(20);
    const enc = encryptMfaSecret(secretBase32);
    try {
      await db.adminMfaCredential.upsert({
        where: { adminUserId: challenge.adminUserId },
        create: {
          adminUserId: challenge.adminUserId,
          encryptedSecret: enc.encryptedSecret,
          encryptionIv: enc.encryptionIv,
          encryptionTag: enc.encryptionTag,
          verifiedAt: null,
        },
        update: {
          encryptedSecret: enc.encryptedSecret,
          encryptionIv: enc.encryptionIv,
          encryptionTag: enc.encryptionTag,
          verifiedAt: null,
          lastUsedTotpStep: null,
          failedMfaAttempts: 0,
          mfaLockedUntil: null,
        },
      });
    } catch (error) {
      // Concurrent requests (e.g., React StrictMode / double-load) may race on first insert.
      if ((error as { code?: string })?.code === "P2002") {
        const winner = await db.adminMfaCredential.findUnique({
          where: { adminUserId: challenge.adminUserId },
        });
        if (!winner || winner.verifiedAt !== null) {
          throw error;
        }
        secretBase32 = decryptMfaSecret(
          winner.encryptedSecret,
          winner.encryptionIv,
          winner.encryptionTag,
        );
      } else {
        throw error;
      }
    }
  }

  return {
    ok: true,
    setup: {
      email: challenge.adminUser.email,
      issuer: ISSUER_NAME,
      manualKey: secretBase32,
      otpauthUri: buildTotpUri(challenge.adminUser.email, ISSUER_NAME, secretBase32),
    },
  };
}

async function createRotatedAdminSession(
  tx: Prisma.TransactionClient,
  adminUserId: string,
  userAgentSummary: string | null,
  now: Date,
): Promise<{ sessionToken: string; state: AdminSessionStateDto }> {
  await seedRbacCatalogue(tx);
  const sessionToken = generateOpaqueAdminToken();
  const idleExpiresAt = new Date(now.getTime() + adminIdleTimeoutMs());
  const expiresAt = new Date(now.getTime() + adminAbsoluteTimeoutMs());

  const created = await tx.adminSession.create({
    data: {
      adminUserId,
      tokenHash: hashAdminToken(sessionToken),
      idleExpiresAt,
      expiresAt,
      lastActivityAt: now,
      userAgentSummary: userAgentSummary ? userAgentSummary.slice(0, 200) : null,
    },
  });

  const profile = await loadAdminProfile(adminUserId, tx);
  if (!profile) throw new Error("ADMIN_PROFILE_MISSING");

  return {
    sessionToken,
    state: {
      authenticated: true,
      admin: profile,
      session: {
        id: created.id,
        createdAt: created.createdAt.toISOString(),
        idleExpiresAt: created.idleExpiresAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
      },
    },
  };
}

export async function completeMfaEnrolment(
  challengeToken: string,
  otpCode: string,
  userAgentSummary: string | null,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<
  | { ok: true; sessionToken: string; recoveryCodes: string[]; state: AdminSessionStateDto }
  | { ok: false; code: "CHALLENGE_INVALID" | "INVALID_OTP" | "OTP_REPLAYED"; message: string }
> {
  return db.$transaction(async (tx) => {
    const challenge = await tx.adminAuthChallenge.findUnique({
      where: { tokenHash: hashAdminToken(challengeToken) },
      include: { adminUser: { include: { mfaCredential: true } } },
    });

    if (
      !challenge
      || challenge.purpose !== "MFA_ENROLMENT"
      || challenge.consumedAt !== null
      || challenge.expiresAt <= now
      || challenge.adminUser.status !== "ACTIVE"
      || challenge.adminUser.mfaEnabled
      || !challenge.adminUser.mfaCredential
    ) {
      return {
        ok: false,
        code: "CHALLENGE_INVALID",
        message: "MFA enrolment session expired. Please sign in again.",
      };
    }

    const cred = challenge.adminUser.mfaCredential;
    const secret = decryptMfaSecret(cred.encryptedSecret, cred.encryptionIv, cred.encryptionTag);
    const check = verifyTotpCode(secret, otpCode, cred.lastUsedTotpStep, now.getTime());

    if (!check.valid) {
      await recordAdminAuditEvent(
        {
          adminUserId: challenge.adminUserId,
          actorEmail: challenge.adminUser.email,
          eventType: "ADMIN_MFA_ENROLMENT_FAILED",
          outcome: "FAILURE",
          correlationId,
          metadata: { replayed: check.replayed },
        },
        tx,
      );
      return {
        ok: false,
        code: check.replayed ? "OTP_REPLAYED" : "INVALID_OTP",
        message: check.replayed
          ? "This verification code was already used. Wait for the next 6-digit code."
          : "Invalid 6-digit verification code. Check your device clock and try again.",
      };
    }

    const recoveryCodes = generateRecoveryCodes();
    await tx.adminMfaRecoveryCode.deleteMany({ where: { adminUserId: challenge.adminUserId } });
    await tx.adminMfaRecoveryCode.createMany({
      data: recoveryCodes.map((code) => ({
        adminUserId: challenge.adminUserId,
        codeHash: hashRecoveryCode(code),
      })),
    });

    await tx.adminMfaCredential.update({
      where: { id: cred.id },
      data: { verifiedAt: now, lastUsedTotpStep: check.matchedStep, failedMfaAttempts: 0, mfaLockedUntil: null },
    });

    await tx.adminUser.update({
      where: { id: challenge.adminUserId },
      data: { mfaEnabled: true, mfaEnrolledAt: now, lastLoginAt: now },
    });

    await tx.adminAuthChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });

    const rotated = await createRotatedAdminSession(tx, challenge.adminUserId, userAgentSummary, now);

    await recordAdminAuditEvent(
      {
        adminUserId: challenge.adminUserId,
        actorEmail: challenge.adminUser.email,
        eventType: "ADMIN_MFA_ENROLLED",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );

    return {
      ok: true,
      sessionToken: rotated.sessionToken,
      recoveryCodes,
      state: rotated.state,
    };
  });
}

export async function verifyMfaChallenge(
  challengeToken: string,
  submittedCode: string,
  useRecoveryCode: boolean,
  userAgentSummary: string | null,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<
  | { ok: true; sessionToken: string; state: AdminSessionStateDto }
  | { ok: false; code: "CHALLENGE_INVALID" | "MFA_LOCKED" | "INVALID_OTP" | "OTP_REPLAYED"; message: string }
> {
  return db.$transaction(async (tx) => {
    const challenge = await tx.adminAuthChallenge.findUnique({
      where: { tokenHash: hashAdminToken(challengeToken) },
      include: { adminUser: { include: { mfaCredential: true } } },
    });

    if (
      !challenge
      || challenge.purpose !== "MFA_VERIFICATION"
      || challenge.consumedAt !== null
      || challenge.expiresAt <= now
      || challenge.adminUser.status !== "ACTIVE"
      || !challenge.adminUser.mfaEnabled
      || !challenge.adminUser.mfaCredential
    ) {
      return {
        ok: false,
        code: "CHALLENGE_INVALID",
        message: "MFA verification session expired. Please sign in again.",
      };
    }

    const cred = challenge.adminUser.mfaCredential;
    if (cred.mfaLockedUntil && cred.mfaLockedUntil > now) {
      await recordAdminAuditEvent(
        {
          adminUserId: challenge.adminUserId,
          actorEmail: challenge.adminUser.email,
          eventType: "ADMIN_MFA_BLOCKED_LOCKED",
          outcome: "DENIED",
          correlationId,
        },
        tx,
      );
      return {
        ok: false,
        code: "MFA_LOCKED",
        message: "Too many failed MFA attempts. Try again later.",
      };
    }

    if (useRecoveryCode) {
      const codeHash = hashRecoveryCode(submittedCode);
      const matched = await tx.adminMfaRecoveryCode.findFirst({
        where: {
          adminUserId: challenge.adminUserId,
          codeHash,
          usedAt: null,
        },
      });
      if (!matched) {
        const nextFails = cred.failedMfaAttempts + 1;
        await tx.adminMfaCredential.update({
          where: { id: cred.id },
          data: {
            failedMfaAttempts: nextFails,
            mfaLockedUntil:
              nextFails >= adminSecurityDefaults.maxFailedMfaAttempts
                ? new Date(now.getTime() + adminSecurityDefaults.mfaLockMinutes * 60_000)
                : null,
          },
        });
        await recordAdminAuditEvent(
          {
            adminUserId: challenge.adminUserId,
            actorEmail: challenge.adminUser.email,
            eventType: "ADMIN_MFA_RECOVERY_FAILED",
            outcome: "FAILURE",
            correlationId,
          },
          tx,
        );
        return {
          ok: false,
          code: "INVALID_OTP",
          message: "Invalid or already used recovery code.",
        };
      }

      await tx.adminMfaRecoveryCode.update({
        where: { id: matched.id },
        data: { usedAt: now },
      });
      await tx.adminMfaCredential.update({
        where: { id: cred.id },
        data: { failedMfaAttempts: 0, mfaLockedUntil: null },
      });
    } else {
      const secret = decryptMfaSecret(cred.encryptedSecret, cred.encryptionIv, cred.encryptionTag);
      const check = verifyTotpCode(secret, submittedCode, cred.lastUsedTotpStep, now.getTime());
      if (!check.valid) {
        const nextFails = cred.failedMfaAttempts + 1;
        await tx.adminMfaCredential.update({
          where: { id: cred.id },
          data: {
            failedMfaAttempts: nextFails,
            mfaLockedUntil:
              nextFails >= adminSecurityDefaults.maxFailedMfaAttempts
                ? new Date(now.getTime() + adminSecurityDefaults.mfaLockMinutes * 60_000)
                : null,
          },
        });
        await recordAdminAuditEvent(
          {
            adminUserId: challenge.adminUserId,
            actorEmail: challenge.adminUser.email,
            eventType: "ADMIN_MFA_VERIFY_FAILED",
            outcome: "FAILURE",
            correlationId,
            metadata: { replayed: check.replayed },
          },
          tx,
        );
        return {
          ok: false,
          code: check.replayed ? "OTP_REPLAYED" : "INVALID_OTP",
          message: check.replayed
            ? "This code was already used. Wait for the next 6-digit code."
            : "Invalid 6-digit authenticator code.",
        };
      }

      await tx.adminMfaCredential.update({
        where: { id: cred.id },
        data: {
          lastUsedTotpStep: check.matchedStep,
          failedMfaAttempts: 0,
          mfaLockedUntil: null,
        },
      });
    }

    await tx.adminUser.update({
      where: { id: challenge.adminUserId },
      data: { lastLoginAt: now },
    });
    await tx.adminAuthChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: now },
    });

    const rotated = await createRotatedAdminSession(tx, challenge.adminUserId, userAgentSummary, now);

    await recordAdminAuditEvent(
      {
        adminUserId: challenge.adminUserId,
        actorEmail: challenge.adminUser.email,
        eventType: useRecoveryCode ? "ADMIN_LOGIN_RECOVERY_CODE_SUCCESS" : "ADMIN_LOGIN_SUCCESS",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );

    return {
      ok: true,
      sessionToken: rotated.sessionToken,
      state: rotated.state,
    };
  });
}

export async function validateAdminSession(
  sessionToken: string,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<AdminSessionStateDto | null> {
  const session = await db.adminSession.findUnique({
    where: { tokenHash: hashAdminToken(sessionToken) },
    include: {
      adminUser: {
        select: { id: true, status: true, mfaEnabled: true },
      },
    },
  });

  if (
    !session
    || session.revokedAt !== null
    || session.expiresAt <= now
    || session.idleExpiresAt <= now
    || session.adminUser.status !== "ACTIVE"
    || !session.adminUser.mfaEnabled
  ) {
    return null;
  }

  const nextIdle = new Date(
    Math.min(now.getTime() + adminIdleTimeoutMs(), session.expiresAt.getTime()),
  );

  const updated = await db.adminSession.update({
    where: { id: session.id },
    data: { idleExpiresAt: nextIdle, lastActivityAt: now },
  });

  const profile = await loadAdminProfile(session.adminUserId, db);
  if (!profile) return null;

  return {
    authenticated: true,
    admin: profile,
    session: {
      id: updated.id,
      createdAt: updated.createdAt.toISOString(),
      idleExpiresAt: updated.idleExpiresAt.toISOString(),
      expiresAt: updated.expiresAt.toISOString(),
    },
  };
}

export async function logoutAdminSession(
  sessionToken: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<void> {
  const session = await db.adminSession.findUnique({
    where: { tokenHash: hashAdminToken(sessionToken) },
    include: { adminUser: { select: { id: true, email: true } } },
  });
  if (!session || session.revokedAt !== null) return;

  await db.$transaction(async (tx) => {
    await tx.adminSession.update({
      where: { id: session.id },
      data: { revokedAt: now, revocationReason: "USER_LOGOUT" },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: session.adminUserId,
        actorEmail: session.adminUser.email,
        eventType: "ADMIN_LOGOUT",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );
  });
}

export async function regenerateAdminRecoveryCodes(
  sessionToken: string,
  currentPassword: string,
  otpCode: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; recoveryCodes: string[] } | { ok: false; message: string }> {
  const validSession = await validateAdminSession(sessionToken, db, now);
  if (!validSession) {
    return { ok: false, message: "Your administrator session is no longer valid." };
  }

  return db.$transaction(async (tx) => {
    const user = await tx.adminUser.findUnique({
      where: { id: validSession.admin.id },
      include: { mfaCredential: true },
    });
    if (!user || !user.passwordHash || !user.mfaCredential) {
      return { ok: false, message: "Administrator security credentials are unavailable." };
    }

    const pwOk = await verifyAdminPassword(currentPassword, user.passwordHash);
    if (!pwOk) {
      await recordAdminAuditEvent(
        {
          adminUserId: user.id,
          actorEmail: user.email,
          eventType: "ADMIN_RECOVERY_CODES_REGEN_FAILED",
          outcome: "FAILURE",
          correlationId,
        },
        tx,
      );
      return { ok: false, message: "Current password or verification code is invalid." };
    }

    const secret = decryptMfaSecret(
      user.mfaCredential.encryptedSecret,
      user.mfaCredential.encryptionIv,
      user.mfaCredential.encryptionTag,
    );
    const otpCheck = verifyTotpCode(secret, otpCode, user.mfaCredential.lastUsedTotpStep, now.getTime());
    if (!otpCheck.valid) {
      return {
        ok: false,
        message: otpCheck.replayed
          ? "Verification code already used. Wait for the next code."
          : "Current password or verification code is invalid.",
      };
    }

    const codes = generateRecoveryCodes();
    await tx.adminMfaCredential.update({
      where: { id: user.mfaCredential.id },
      data: { lastUsedTotpStep: otpCheck.matchedStep },
    });
    await tx.adminMfaRecoveryCode.deleteMany({ where: { adminUserId: user.id } });
    await tx.adminMfaRecoveryCode.createMany({
      data: codes.map((c) => ({ adminUserId: user.id, codeHash: hashRecoveryCode(c) })),
    });

    await recordAdminAuditEvent(
      {
        adminUserId: user.id,
        actorEmail: user.email,
        eventType: "ADMIN_RECOVERY_CODES_REGENERATED",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );

    return { ok: true, recoveryCodes: codes };
  });
}

export async function requestAdminPasswordReset(
  rawEmail: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ genericMessage: string; devResetToken?: string }> {
  const email = normalizeAdminEmail(rawEmail);
  const genericMessage =
    "If an active administrator account exists for this email address, password recovery instructions have been prepared.";

  const user = await db.adminUser.findUnique({
    where: { email },
    select: { id: true, email: true, status: true },
  });

  if (!user || user.status !== "ACTIVE") {
    await recordAdminAuditEvent(
      {
        actorEmail: email,
        eventType: "ADMIN_PASSWORD_RESET_REQUEST_IGNORED",
        outcome: "FAILURE",
        correlationId,
      },
      db,
    );
    return { genericMessage };
  }

  const rawToken = generateOpaqueAdminToken();
  const expiresAt = new Date(
    now.getTime() + adminSecurityDefaults.passwordResetTokenMinutes * 60_000,
  );

  await db.$transaction(async (tx) => {
    await tx.adminActionToken.create({
      data: {
        adminUserId: user.id,
        purpose: "PASSWORD_RESET",
        tokenHash: hashAdminToken(rawToken),
        expiresAt,
      },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: user.id,
        actorEmail: user.email,
        eventType: "ADMIN_PASSWORD_RESET_REQUESTED",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );
  });

  return {
    genericMessage,
    ...(process.env.NODE_ENV !== "production" ? { devResetToken: rawToken } : {}),
  };
}

export async function completeAdminPasswordReset(
  rawToken: string,
  newPassword: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  const strengthError = validateAdminPasswordStrength(newPassword);
  if (strengthError) return { ok: false, message: strengthError };

  const tokenRecord = await db.adminActionToken.findUnique({
    where: { tokenHash: hashAdminToken(rawToken) },
    include: { adminUser: { select: { id: true, email: true, status: true } } },
  });

  if (
    !tokenRecord
    || tokenRecord.purpose !== "PASSWORD_RESET"
    || tokenRecord.consumedAt !== null
    || tokenRecord.expiresAt <= now
    || tokenRecord.adminUser.status !== "ACTIVE"
  ) {
    return { ok: false, message: "Password recovery token is invalid or expired." };
  }

  const passwordHash = await hashAdminPassword(newPassword);

  await db.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: { id: tokenRecord.adminUserId },
      data: { passwordHash, passwordChangedAt: now, failedLoginAttempts: 0, lockedUntil: null },
    });
    await tx.adminActionToken.update({
      where: { id: tokenRecord.id },
      data: { consumedAt: now },
    });
    await tx.adminSession.updateMany({
      where: { adminUserId: tokenRecord.adminUserId, revokedAt: null },
      data: { revokedAt: now, revocationReason: "PASSWORD_RESET" },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: tokenRecord.adminUserId,
        actorEmail: tokenRecord.adminUser.email,
        eventType: "ADMIN_PASSWORD_RESET_COMPLETED",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );
  });

  return { ok: true };
}

export async function activateAdminAccount(
  rawToken: string,
  newPassword: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  const strengthError = validateAdminPasswordStrength(newPassword);
  if (strengthError) return { ok: false, message: strengthError };

  const tokenRecord = await db.adminActionToken.findUnique({
    where: { tokenHash: hashAdminToken(rawToken) },
    include: { adminUser: { select: { id: true, email: true, status: true } } },
  });

  if (
    !tokenRecord
    || tokenRecord.purpose !== "ACCOUNT_ACTIVATION"
    || tokenRecord.consumedAt !== null
    || tokenRecord.expiresAt <= now
    || tokenRecord.adminUser.status !== "PENDING_ACTIVATION"
  ) {
    return { ok: false, message: "Account activation link is invalid or expired." };
  }

  const passwordHash = await hashAdminPassword(newPassword);

  await db.$transaction(async (tx) => {
    await tx.adminUser.update({
      where: { id: tokenRecord.adminUserId },
      data: {
        status: "ACTIVE",
        emailVerifiedAt: now,
        passwordHash,
        passwordChangedAt: now,
      },
    });
    await tx.adminActionToken.update({
      where: { id: tokenRecord.id },
      data: { consumedAt: now },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: tokenRecord.adminUserId,
        actorEmail: tokenRecord.adminUser.email,
        eventType: "ADMIN_ACCOUNT_ACTIVATED",
        outcome: "SUCCESS",
        correlationId,
      },
      tx,
    );
  });

  return { ok: true };
}
