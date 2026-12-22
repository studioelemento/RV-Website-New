import "server-only";
import { maskIdentifierHint } from "@shared/admin-integrations";
import type { TurnstileIntegrationDetailDto } from "@shared/phase10b";
import type { AdminProfileDto } from "@shared/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { decryptMfaSecret, verifyTotpCode } from "@/security/admin-crypto";
import {
  decryptIntegrationSecret,
  encryptIntegrationSecret,
} from "@/security/integration-crypto";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

type TurnstileConfigJson = {
  siteKey?: string | null;
  enabledForms?: string[];
};

const CLOUDFLARE_TEST_SECRETS = new Set([
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
]);

export async function getTurnstileIntegrationDetail(
  db: PrismaClient = getPrisma(),
): Promise<TurnstileIntegrationDetailDto> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "CLOUDFLARE_TURNSTILE" },
    include: { secrets: { where: { secretKey: "turnstile_secret" } } },
  });
  const cfg = (row?.configJson as TurnstileConfigJson | null) ?? {};
  const mode: "TEST" | "LIVE" = row?.mode === "LIVE" ? "LIVE" : "TEST";
  const dbSecret = row?.secrets.find((s) => s.environment === mode) ?? null;

  const envSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim() || null;
  const envSecret = process.env.TURNSTILE_SECRET_KEY?.trim() || null;

  let source: TurnstileIntegrationDetailDto["source"] = "UNCONFIGURED";
  let siteKey = cfg.siteKey ?? null;
  let secretConfigured = Boolean(dbSecret);
  let secretHint = dbSecret?.maskedHint ?? null;

  if (siteKey || dbSecret) {
    source = "DATABASE";
    if (dbSecret) {
      try {
        decryptIntegrationSecret(dbSecret);
      } catch {
        source = "DECRYPTION_ERROR";
      }
    }
  } else if (envSiteKey || envSecret) {
    source = "ENVIRONMENT";
    siteKey = envSiteKey;
    secretConfigured = Boolean(envSecret);
    secretHint = envSecret ? maskIdentifierHint(envSecret) : null;
  }

  return {
    isEnabled: Boolean(row?.isEnabled),
    siteKey,
    secretConfigured,
    secretHint,
    enabledForms: cfg.enabledForms ?? ["reviews", "order_tracking"],
    mode,
    source,
    ready: source !== "DECRYPTION_ERROR" && Boolean(siteKey && secretConfigured),
    lastVerifiedAt: row?.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    lastVerificationStatus: row?.lastVerificationStatus ?? null,
    lastVerificationMessage: row?.lastVerificationMessage ?? null,
  };
}

/**
 * Runtime secret resolver consumed by `captcha.ts` (DB > ENV fallback, fail closed on decryption error).
 */
export async function resolveTurnstileRuntimeConfig(
  db: PrismaClient = getPrisma(),
): Promise<
  | { ok: true; enabled: boolean; mode: "TEST" | "LIVE"; siteKey: string | null; secretKey: string | null; enabledForms: string[] }
  | { ok: false; code: "DECRYPTION_ERROR" }
> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "CLOUDFLARE_TURNSTILE" },
    include: { secrets: { where: { secretKey: "turnstile_secret" } } },
  });
  const cfg = (row?.configJson as TurnstileConfigJson | null) ?? {};
  const mode: "TEST" | "LIVE" = row?.mode === "LIVE" ? "LIVE" : "TEST";
  const dbSecret = row?.secrets.find((s) => s.environment === mode) ?? null;

  if (cfg.siteKey || dbSecret) {
    let secretKey: string | null = null;
    if (dbSecret) {
      try {
        secretKey = decryptIntegrationSecret(dbSecret);
      } catch {
        return { ok: false, code: "DECRYPTION_ERROR" };
      }
    }
    if (process.env.NODE_ENV === "production" && secretKey && CLOUDFLARE_TEST_SECRETS.has(secretKey)) {
      return { ok: true, enabled: false, mode, siteKey: null, secretKey: null, enabledForms: [] };
    }
    return {
      ok: true,
      enabled: Boolean(row?.isEnabled),
      mode,
      siteKey: cfg.siteKey ?? null,
      secretKey,
      enabledForms: cfg.enabledForms ?? ["reviews", "order_tracking"],
    };
  }

  return {
    ok: true,
    enabled: Boolean(process.env.TURNSTILE_SECRET_KEY?.trim()),
    mode: process.env.TURNSTILE_SECRET_KEY && CLOUDFLARE_TEST_SECRETS.has(process.env.TURNSTILE_SECRET_KEY) ? "TEST" : "LIVE",
    siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim() || null,
    secretKey: process.env.TURNSTILE_SECRET_KEY?.trim() || null,
    enabledForms: ["reviews", "order_tracking"],
  };
}

export async function updateTurnstileIntegration(
  input: {
    isEnabled: boolean;
    mode: "TEST" | "LIVE";
    siteKey: string;
    secretKey?: string | null;
    enabledForms?: string[];
    otpCode?: string | null;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; turnstile: TurnstileIntegrationDetailDto } | ServiceError> {
  const code = input.otpCode?.trim() ?? "";
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 403, code: "STEP_UP_MFA_REQUIRED", message: "Enter your current 6-digit authenticator code." };
  }
  const mfa = await db.adminMfaCredential.findUnique({ where: { adminUserId: actor.admin.id } });
  if (!mfa || !mfa.verifiedAt) {
    return { ok: false, status: 403, code: "MFA_NOT_ENROLLED", message: "Active MFA enrolment is required." };
  }
  const check = verifyTotpCode(decryptMfaSecret(mfa.encryptedSecret, mfa.encryptionIv, mfa.encryptionTag), code, mfa.lastUsedTotpStep);
  if (!check.valid) {
    return { ok: false, status: 403, code: check.replayed ? "OTP_REPLAYED" : "INVALID_OTP", message: "Invalid or replayed authenticator code." };
  }
  await db.adminMfaCredential.update({ where: { id: mfa.id }, data: { lastUsedTotpStep: check.matchedStep } });

  if (process.env.NODE_ENV === "production" && input.secretKey && CLOUDFLARE_TEST_SECRETS.has(input.secretKey.trim())) {
    return { ok: false, status: 422, code: "TEST_KEYS_FORBIDDEN_IN_PROD", message: "Cloudflare official test keys cannot be saved in production." };
  }

  const integration = await db.serviceIntegration.upsert({
    where: { provider: "CLOUDFLARE_TURNSTILE" },
    create: {
      provider: "CLOUDFLARE_TURNSTILE",
      isEnabled: input.isEnabled,
      mode: input.mode,
      configJson: {
        siteKey: input.siteKey.trim(),
        enabledForms: input.enabledForms ?? ["reviews", "order_tracking"],
      },
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      isEnabled: input.isEnabled,
      mode: input.mode,
      configJson: {
        siteKey: input.siteKey.trim(),
        enabledForms: input.enabledForms ?? ["reviews", "order_tracking"],
      },
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  if (input.secretKey?.trim()) {
    const enc = encryptIntegrationSecret(input.secretKey.trim());
    await db.integrationSecret.upsert({
      where: {
        integrationId_environment_secretKey: {
          integrationId: integration.id,
          environment: input.mode,
          secretKey: "turnstile_secret",
        },
      },
      create: {
        integrationId: integration.id,
        environment: input.mode,
        secretKey: "turnstile_secret",
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        maskedHint: maskIdentifierHint(input.secretKey.trim()),
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
      update: {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        maskedHint: maskIdentifierHint(input.secretKey.trim()),
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
  }

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "TURNSTILE_CONFIG_UPDATED",
      targetType: "ServiceIntegration",
      targetRef: "CLOUDFLARE_TURNSTILE",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { isEnabled: input.isEnabled, mode: input.mode, secretUpdated: Boolean(input.secretKey?.trim()) },
    },
    db,
  );

  return { ok: true, turnstile: await getTurnstileIntegrationDetail(db) };
}
