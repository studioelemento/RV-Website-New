import "server-only";
import {
  maskIdentifierHint,
  RAZORPAY_REQUIRED_WEBHOOK_EVENTS,
  validateRazorpayKeyIdFormat,
  type IntegrationCardDto,
  type IntegrationMode,
  type IntegrationsOverviewDto,
  type IntegrationSourceType,
  type RazorpayEnvironmentConfigDto,
  type RazorpayIntegrationDetailDto,
} from "@shared/admin-integrations";
import type { AdminProfileDto } from "@shared/admin";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { decryptMfaSecret, verifyTotpCode } from "@/security/admin-crypto";
import {
  CURRENT_INTEGRATION_KEY_VERSION,
  decryptIntegrationSecret,
  encryptIntegrationSecret,
  generateWebhookSecret,
  isIntegrationEncryptionKeyExplicitlyConfigured,
} from "@/security/integration-crypto";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { getGoogleAnalyticsAdminConfig } from "@/services/settings/website-settings";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

type RazorpayConfigJson = {
  testKeyId?: string | null;
  liveKeyId?: string | null;
  lastWebhookVerifiedAt?: string | null;
};

function getBackendPublicOrigin(): string {
  const configured =
    process.env.BACKEND_PUBLIC_URL?.trim() ||
    process.env.API_BASE_URL?.trim() ||
    "http://127.0.0.1:3001";
  return configured.replace(/\/+$/, "");
}

function getEnvFallbackRazorpay(mode: IntegrationMode): {
  keyId: string | null;
  keySecret: string | null;
  webhookSecret: string | null;
} {
  if (mode === "TEST") {
    return {
      keyId: process.env.RAZORPAY_TEST_KEY_ID?.trim() || null,
      keySecret: process.env.RAZORPAY_TEST_KEY_SECRET?.trim() || null,
      webhookSecret: process.env.RAZORPAY_TEST_WEBHOOK_SECRET?.trim() || null,
    };
  }
  return {
    keyId: process.env.RAZORPAY_LIVE_KEY_ID?.trim() || process.env.RAZORPAY_KEY_ID?.trim() || null,
    keySecret: process.env.RAZORPAY_LIVE_KEY_SECRET?.trim() || process.env.RAZORPAY_KEY_SECRET?.trim() || null,
    webhookSecret: process.env.RAZORPAY_LIVE_WEBHOOK_SECRET?.trim() || process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null,
  };
}

/**
 * Verifies a fresh TOTP code against the administrator's enrolled MFA secret
 * for sensitive integration mutations (mode switch to LIVE, enabling payments,
 * replacing credentials, or rotating webhook secrets).
 */
async function requireStepUpMfa(
  actor: Actor,
  otpCode: string | null | undefined,
  db: PrismaClient,
): Promise<ServiceError | null> {
  const code = otpCode?.trim() ?? "";
  if (!/^\d{6}$/.test(code)) {
    return {
      ok: false,
      status: 403,
      code: "STEP_UP_MFA_REQUIRED",
      message: "Enter your current 6-digit authenticator (TOTP) code to authorize this sensitive integration change.",
    };
  }
  const mfa = await db.adminMfaCredential.findUnique({ where: { adminUserId: actor.admin.id } });
  if (!mfa || !mfa.verifiedAt) {
    return {
      ok: false,
      status: 403,
      code: "MFA_NOT_ENROLLED",
      message: "Active MFA enrolment is required to modify integration credentials.",
    };
  }
  const base32Secret = decryptMfaSecret(mfa.encryptedSecret, mfa.encryptionIv, mfa.encryptionTag);
  const check = verifyTotpCode(base32Secret, code, mfa.lastUsedTotpStep);
  if (!check.valid) {
    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "INTEGRATION_MFA_STEP_UP_FAILED",
        targetType: "ServiceIntegration",
        targetRef: "RAZORPAY",
        outcome: "DENIED",
        correlationId: actor.correlationId,
        metadata: { replayed: check.replayed },
      },
      db,
    );
    return {
      ok: false,
      status: 403,
      code: check.replayed ? "OTP_REPLAYED" : "INVALID_OTP",
      message: check.replayed
        ? "That authenticator code was already used. Wait for the next code and try again."
        : "Invalid 6-digit authenticator code.",
    };
  }
  await db.adminMfaCredential.update({
    where: { id: mfa.id },
    data: { lastUsedTotpStep: check.matchedStep },
  });
  return null;
}

export async function getRazorpayActiveMode(
  db: PrismaClient = getPrisma(),
): Promise<{ isEnabled: boolean; mode: IntegrationMode }> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "RAZORPAY" },
    select: { isEnabled: true, mode: true },
  });
  return {
    isEnabled: Boolean(row?.isEnabled),
    mode: row?.mode === "LIVE" ? "LIVE" : "TEST",
  };
}

/**
 * Deterministic Razorpay credential resolver:
 * 1. Database-configured credentials (when present for the requested mode) take precedence.
 * 2. If DB ciphertext fails decryption, FAIL CLOSED (never silently fall back to env vars).
 * 3. Otherwise fall back to explicitly documented environment variables.
 */
export async function resolveRazorpayCredentials(
  mode: IntegrationMode,
  db: PrismaClient = getPrisma(),
): Promise<
  | {
      ok: true;
      mode: IntegrationMode;
      source: "DATABASE" | "ENVIRONMENT";
      keyId: string;
      keySecret: string;
      webhookSecret: string | null;
      previousWebhookSecret: string | null;
      keyIdHint: string;
    }
  | { ok: false; code: "UNCONFIGURED" | "DECRYPTION_ERROR"; message: string; missingFields: string[] }
> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "RAZORPAY" },
    include: { secrets: { where: { environment: mode } } },
  });
  const cfg = (row?.configJson as RazorpayConfigJson | null) ?? {};
  const dbKeyId = (mode === "TEST" ? cfg.testKeyId : cfg.liveKeyId)?.trim() || null;
  const dbKeySecretRow = row?.secrets.find((s) => s.secretKey === "key_secret") ?? null;
  const dbWebhookRow = row?.secrets.find((s) => s.secretKey === "webhook_secret") ?? null;
  const dbPrevWebhookRow = row?.secrets.find((s) => s.secretKey === "webhook_secret_previous") ?? null;

  if (dbKeyId || dbKeySecretRow || dbWebhookRow || dbPrevWebhookRow) {
    let keySecret: string | null = null;
    let webhookSecret: string | null = null;
    let previousWebhookSecret: string | null = null;
    const graceCutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    try {
      if (dbKeySecretRow) {
        keySecret = decryptIntegrationSecret({
          ciphertext: dbKeySecretRow.ciphertext,
          iv: dbKeySecretRow.iv,
          authTag: dbKeySecretRow.authTag,
          keyVersion: dbKeySecretRow.keyVersion,
        });
      }
      if (dbWebhookRow) {
        webhookSecret = decryptIntegrationSecret({
          ciphertext: dbWebhookRow.ciphertext,
          iv: dbWebhookRow.iv,
          authTag: dbWebhookRow.authTag,
          keyVersion: dbWebhookRow.keyVersion,
        });
      }
      if (dbPrevWebhookRow && dbPrevWebhookRow.rotatedAt.getTime() >= graceCutoffMs) {
        previousWebhookSecret = decryptIntegrationSecret({
          ciphertext: dbPrevWebhookRow.ciphertext,
          iv: dbPrevWebhookRow.iv,
          authTag: dbPrevWebhookRow.authTag,
          keyVersion: dbPrevWebhookRow.keyVersion,
        });
      }
    } catch {
      return {
        ok: false,
        code: "DECRYPTION_ERROR",
        message: `Stored Razorpay ${mode} credentials could not be decrypted with the current INTEGRATION_ENCRYPTION_KEY. Failing closed.`,
        missingFields: [],
      };
    }

    const missing: string[] = [];
    if (!dbKeyId) missing.push(`${mode} Key ID`);
    if (!keySecret) missing.push(`${mode} Key Secret`);
    if (missing.length > 0) {
      return {
        ok: false,
        code: "UNCONFIGURED",
        message: `Incomplete Razorpay ${mode} configuration: missing ${missing.join(", ")}.`,
        missingFields: missing,
      };
    }
    return {
      ok: true,
      mode,
      source: "DATABASE",
      keyId: dbKeyId!,
      keySecret: keySecret!,
      webhookSecret,
      previousWebhookSecret,
      keyIdHint: maskIdentifierHint(dbKeyId) ?? "••••",
    };
  }

  // Fallback to documented environment variables
  const env = getEnvFallbackRazorpay(mode);
  const missing: string[] = [];
  if (!env.keyId) missing.push(`${mode} Key ID`);
  if (!env.keySecret) missing.push(`${mode} Key Secret`);
  if (missing.length > 0) {
    return {
      ok: false,
      code: "UNCONFIGURED",
      message: `Razorpay ${mode} credentials are not configured in Admin Integrations or backend environment.`,
      missingFields: missing,
    };
  }

  return {
    ok: true,
    mode,
    source: "ENVIRONMENT",
    keyId: env.keyId!,
    keySecret: env.keySecret!,
    webhookSecret: env.webhookSecret,
    previousWebhookSecret: null,
    keyIdHint: maskIdentifierHint(env.keyId) ?? "••••",
  };
}

/**
 * Safeguard ensuring existing outstanding payment attempts or refunds
 * are routed strictly to the exact Razorpay environment recorded on the PaymentAttempt,
 * never silently redirected after an admin switches mode or rotates accounts.
 */
export function assertPaymentAttemptModeMatch(
  attemptMode: IntegrationMode | null,
  activeMode: IntegrationMode,
): { ok: true } | { ok: false; code: "ENVIRONMENT_MISMATCH"; message: string } {
  if (attemptMode && attemptMode !== activeMode) {
    return {
      ok: false,
      code: "ENVIRONMENT_MISMATCH",
      message: `Payment attempt belongs to Razorpay ${attemptMode} mode and cannot be routed through ${activeMode} credentials.`,
    };
  }
  return { ok: true };
}

function buildEnvConfigDto(
  mode: IntegrationMode,
  row: {
    configJson: Prisma.JsonValue | null;
    secrets: {
      environment: string;
      secretKey: string;
      maskedHint: string | null;
      rotatedAt: Date;
      ciphertext: string;
      iv: string;
      authTag: string;
      keyVersion: number;
    }[];
  } | null,
): RazorpayEnvironmentConfigDto {
  const origin = getBackendPublicOrigin();
  const webhookUrl = `${origin}/api/v1/webhooks/razorpay/${mode.toLowerCase()}`;
  const cfg = (row?.configJson as RazorpayConfigJson | null) ?? {};
  const dbKeyId = (mode === "TEST" ? cfg.testKeyId : cfg.liveKeyId)?.trim() || null;
  const dbKeySecret = row?.secrets.find((s) => s.environment === mode && s.secretKey === "key_secret") ?? null;
  const dbWebhook = row?.secrets.find((s) => s.environment === mode && s.secretKey === "webhook_secret") ?? null;
  const env = getEnvFallbackRazorpay(mode);

  const hasDbAny = Boolean(dbKeyId || dbKeySecret || dbWebhook);
  let source: IntegrationSourceType = "UNCONFIGURED";
  let keyId = dbKeyId;
  let keySecretConfigured = Boolean(dbKeySecret);
  let keySecretHint = dbKeySecret?.maskedHint ?? null;
  let webhookSecretConfigured = Boolean(dbWebhook);
  let webhookSecretHint = dbWebhook?.maskedHint ?? null;

  if (hasDbAny) {
    source = "DATABASE";
    // Check decryptability without returning secret value
    try {
      if (dbKeySecret) decryptIntegrationSecret(dbKeySecret);
      if (dbWebhook) decryptIntegrationSecret(dbWebhook);
    } catch {
      source = "DECRYPTION_ERROR";
    }
  } else if (env.keyId || env.keySecret || env.webhookSecret) {
    source = "ENVIRONMENT";
    keyId = env.keyId;
    keySecretConfigured = Boolean(env.keySecret);
    keySecretHint = env.keySecret ? maskIdentifierHint(env.keySecret) : null;
    webhookSecretConfigured = Boolean(env.webhookSecret);
    webhookSecretHint = env.webhookSecret ? maskIdentifierHint(env.webhookSecret) : null;
  }

  const missingFields: string[] = [];
  if (!keyId) missingFields.push(`${mode} Key ID`);
  if (!keySecretConfigured) missingFields.push(`${mode} Key Secret`);
  if (!webhookSecretConfigured) missingFields.push(`${mode} Webhook Secret`);

  return {
    mode,
    keyId,
    keyIdHint: maskIdentifierHint(keyId),
    keySecretConfigured,
    keySecretHint,
    keySecretRotatedAt: dbKeySecret ? dbKeySecret.rotatedAt.toISOString() : null,
    webhookSecretConfigured,
    webhookSecretHint,
    webhookSecretRotatedAt: dbWebhook ? dbWebhook.rotatedAt.toISOString() : null,
    webhookUrl,
    source,
    ready: source !== "DECRYPTION_ERROR" && missingFields.length === 0,
    missingFields,
  };
}

export async function getIntegrationsOverviewDto(
  canManage: boolean,
  db: PrismaClient = getPrisma(),
): Promise<IntegrationsOverviewDto> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "RAZORPAY" },
    include: { secrets: true },
  });
  const cfg = (row?.configJson as RazorpayConfigJson | null) ?? {};
  const mode: IntegrationMode = row?.mode === "LIVE" ? "LIVE" : "TEST";
  const testDto = buildEnvConfigDto("TEST", row);
  const liveDto = buildEnvConfigDto("LIVE", row);
  const activeDto = mode === "LIVE" ? liveDto : testDto;

  const razorpay: RazorpayIntegrationDetailDto = {
    provider: "RAZORPAY",
    isEnabled: Boolean(row?.isEnabled),
    mode,
    encryptionKeyConfigured:
      isIntegrationEncryptionKeyExplicitlyConfigured() || process.env.NODE_ENV !== "production",
    encryptionKeyVersion: CURRENT_INTEGRATION_KEY_VERSION,
    lastVerifiedAt: row?.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    lastVerificationStatus: row?.lastVerificationStatus ?? null,
    lastVerificationMessage: row?.lastVerificationMessage ?? null,
    lastWebhookVerifiedAt: cfg.lastWebhookVerifiedAt ?? null,
    webhookVerificationNote:
      "Testing the API connection verifies Key ID and Key Secret only — it does NOT verify webhook delivery.",
    requiredWebhookEvents: RAZORPAY_REQUIRED_WEBHOOK_EVENTS,
    updatedByEmail: row?.updatedByEmail ?? null,
    updatedAt: (row?.updatedAt ?? new Date(0)).toISOString(),
    test: testDto,
    live: liveDto,
  };

  const gaConfig = await getGoogleAnalyticsAdminConfig(db);

  const cards: IntegrationCardDto[] = [
    {
      provider: "RAZORPAY",
      name: "Razorpay",
      category: "Payments",
      purpose: "Online payment collection, verified signatures, and refund settlement callbacks.",
      availability: "OPERATIONAL",
      targetPhase: "Phase 10A",
      isEnabled: razorpay.isEnabled,
      mode: razorpay.mode,
      configured: activeDto.ready,
      statusLabel:
        activeDto.source === "DECRYPTION_ERROR"
          ? "Decryption Error"
          : activeDto.ready
            ? `${mode} Ready`
            : "Needs Configuration",
      lastVerifiedAt: razorpay.lastVerifiedAt,
      lastVerificationStatus: razorpay.lastVerificationStatus,
      lastVerificationMessage: razorpay.lastVerificationMessage,
      source: activeDto.source,
    },
    {
      provider: "SMTP",
      name: "SMTP Email",
      category: "Notifications",
      purpose: "Transactional order confirmations, dispatch alerts, and refund notifications.",
      availability: "PLANNED",
      targetPhase: "Phase 10B",
      isEnabled: false,
      mode: "TEST",
      configured: false,
      statusLabel: "Planned (Phase 10B)",
      lastVerifiedAt: null,
      lastVerificationStatus: null,
      lastVerificationMessage: null,
      source: "UNCONFIGURED",
    },
    {
      provider: "CLOUDFLARE_TURNSTILE",
      name: "Cloudflare Turnstile",
      category: "Security",
      purpose: "Managed bot protection for enquiries, reviews, and public forms.",
      availability: "PLANNED",
      targetPhase: "Phase 10B",
      isEnabled: false,
      mode: "TEST",
      configured: Boolean(process.env.TURNSTILE_SECRET_KEY?.trim()),
      statusLabel: "Env Managed (Phase 10B)",
      lastVerifiedAt: null,
      lastVerificationStatus: null,
      lastVerificationMessage: null,
      source: process.env.TURNSTILE_SECRET_KEY?.trim() ? "ENVIRONMENT" : "UNCONFIGURED",
    },
    {
      provider: "GOOGLE_ANALYTICS",
      name: "Google Analytics 4",
      category: "Analytics",
      purpose: "Optional consent-gated GA4 telemetry with sanitized URLs and verified purchase deduplication.",
      availability: "OPERATIONAL",
      targetPhase: "Phase 11B",
      isEnabled: gaConfig.enabled,
      mode: "LIVE",
      configured: gaConfig.configured,
      statusLabel: gaConfig.enabled
        ? "Enabled (Consent-Gated)"
        : gaConfig.configured
          ? "Configured (Disabled)"
          : "Not Configured",
      lastVerifiedAt: gaConfig.updatedAt,
      lastVerificationStatus: gaConfig.configured ? "VALID_ID" : null,
      lastVerificationMessage: gaConfig.configured
        ? `Measurement ID ${gaConfig.measurementId} configured. Activates only after visitor analytics consent.`
        : "Optional integration disabled until a GA4 Measurement ID is configured.",
      source: gaConfig.configured ? "DATABASE" : "UNCONFIGURED",
    },
  ];

  return { cards, razorpay, canManage, googleAnalytics: gaConfig };
}

export async function updateRazorpayIntegration(
  input: {
    isEnabled?: boolean;
    mode?: IntegrationMode;
    testKeyId?: string | null;
    testKeySecret?: string | null;
    testWebhookSecret?: string | null;
    liveKeyId?: string | null;
    liveKeySecret?: string | null;
    liveWebhookSecret?: string | null;
    otpCode?: string | null;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; overview: IntegrationsOverviewDto } | ServiceError> {
  const existing = await db.serviceIntegration.findUnique({
    where: { provider: "RAZORPAY" },
    include: { secrets: true },
  });
  const currentMode: IntegrationMode = existing?.mode === "LIVE" ? "LIVE" : "TEST";
  const nextMode: IntegrationMode = input.mode === "LIVE" ? "LIVE" : input.mode === "TEST" ? "TEST" : currentMode;
  const nextEnabled = typeof input.isEnabled === "boolean" ? input.isEnabled : Boolean(existing?.isEnabled);

  const hasSecretChange = Boolean(
    input.testKeySecret?.trim() ||
      input.testWebhookSecret?.trim() ||
      input.liveKeySecret?.trim() ||
      input.liveWebhookSecret?.trim(),
  );
  const sensitiveChange =
    hasSecretChange ||
    nextMode !== currentMode ||
    (nextEnabled && !existing?.isEnabled) ||
    (nextMode === "LIVE" && input.liveKeyId !== undefined);

  if (sensitiveChange) {
    const mfaErr = await requireStepUpMfa(actor, input.otpCode, db);
    if (mfaErr) return mfaErr;
  }

  // Validate key IDs
  const prevCfg = (existing?.configJson as RazorpayConfigJson | null) ?? {};
  const nextTestKeyId = input.testKeyId !== undefined ? (input.testKeyId?.trim() || null) : (prevCfg.testKeyId ?? null);
  const nextLiveKeyId = input.liveKeyId !== undefined ? (input.liveKeyId?.trim() || null) : (prevCfg.liveKeyId ?? null);

  if (nextTestKeyId) {
    const err = validateRazorpayKeyIdFormat(nextTestKeyId, "TEST");
    if (err) return { ok: false, status: 422, code: "INVALID_TEST_KEY_ID", message: err };
  }
  if (nextLiveKeyId) {
    const err = validateRazorpayKeyIdFormat(nextLiveKeyId, "LIVE");
    if (err) return { ok: false, status: 422, code: "INVALID_LIVE_KEY_ID", message: err };
  }

  const integration = await db.serviceIntegration.upsert({
    where: { provider: "RAZORPAY" },
    create: {
      provider: "RAZORPAY",
      isEnabled: nextEnabled,
      mode: nextMode,
      configJson: { testKeyId: nextTestKeyId, liveKeyId: nextLiveKeyId, lastWebhookVerifiedAt: prevCfg.lastWebhookVerifiedAt ?? null },
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      isEnabled: nextEnabled,
      mode: nextMode,
      configJson: { testKeyId: nextTestKeyId, liveKeyId: nextLiveKeyId, lastWebhookVerifiedAt: prevCfg.lastWebhookVerifiedAt ?? null },
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  const secretWrites: { env: IntegrationMode; key: string; raw: string | null | undefined }[] = [
    { env: "TEST", key: "key_secret", raw: input.testKeySecret },
    { env: "TEST", key: "webhook_secret", raw: input.testWebhookSecret },
    { env: "LIVE", key: "key_secret", raw: input.liveKeySecret },
    { env: "LIVE", key: "webhook_secret", raw: input.liveWebhookSecret },
  ];

  const rotatedKeys: string[] = [];
  for (const sw of secretWrites) {
    const clean = sw.raw?.trim();
    if (!clean) continue; // Preserve existing secret when left blank!
    const enc = encryptIntegrationSecret(clean);
    await db.integrationSecret.upsert({
      where: {
        integrationId_environment_secretKey: {
          integrationId: integration.id,
          environment: sw.env,
          secretKey: sw.key,
        },
      },
      create: {
        integrationId: integration.id,
        environment: sw.env,
        secretKey: sw.key,
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        maskedHint: maskIdentifierHint(clean),
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
      update: {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        maskedHint: maskIdentifierHint(clean),
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
    rotatedKeys.push(`${sw.env}.${sw.key}`);
  }

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: nextMode !== currentMode ? "RAZORPAY_MODE_CHANGED" : "RAZORPAY_CONFIG_UPDATED",
      targetType: "ServiceIntegration",
      targetRef: "RAZORPAY",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        isEnabled: nextEnabled,
        previousMode: currentMode,
        newMode: nextMode,
        rotatedFields: rotatedKeys,
      },
    },
    db,
  );

  return { ok: true, overview: await getIntegrationsOverviewDto(true, db) };
}

/**
 * Generates a fresh cryptographically strong webhook secret, encrypts it at rest,
 * and returns the plaintext ONCE so the administrator can copy it into Razorpay Dashboard.
 */
export async function rotateRazorpayWebhookSecret(
  mode: IntegrationMode,
  otpCode: string | null | undefined,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; mode: IntegrationMode; webhookSecret: string; overview: IntegrationsOverviewDto } | ServiceError> {
  const mfaErr = await requireStepUpMfa(actor, otpCode, db);
  if (mfaErr) return mfaErr;

  const integration = await db.serviceIntegration.upsert({
    where: { provider: "RAZORPAY" },
    create: {
      provider: "RAZORPAY",
      isEnabled: false,
      mode: "TEST",
      configJson: {},
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  // Preserve outgoing encrypted webhook secret for 24-hour retry verification grace window
  const existingWebhookSecret = await db.integrationSecret.findUnique({
    where: {
      integrationId_environment_secretKey: {
        integrationId: integration.id,
        environment: mode,
        secretKey: "webhook_secret",
      },
    },
  });
  if (existingWebhookSecret) {
    await db.integrationSecret.upsert({
      where: {
        integrationId_environment_secretKey: {
          integrationId: integration.id,
          environment: mode,
          secretKey: "webhook_secret_previous",
        },
      },
      create: {
        integrationId: integration.id,
        environment: mode,
        secretKey: "webhook_secret_previous",
        ciphertext: existingWebhookSecret.ciphertext,
        iv: existingWebhookSecret.iv,
        authTag: existingWebhookSecret.authTag,
        keyVersion: existingWebhookSecret.keyVersion,
        maskedHint: existingWebhookSecret.maskedHint,
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
      update: {
        ciphertext: existingWebhookSecret.ciphertext,
        iv: existingWebhookSecret.iv,
        authTag: existingWebhookSecret.authTag,
        keyVersion: existingWebhookSecret.keyVersion,
        maskedHint: existingWebhookSecret.maskedHint,
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
  }

  const newSecret = generateWebhookSecret();
  const enc = encryptIntegrationSecret(newSecret);
  await db.integrationSecret.upsert({
    where: {
      integrationId_environment_secretKey: {
        integrationId: integration.id,
        environment: mode,
        secretKey: "webhook_secret",
      },
    },
    create: {
      integrationId: integration.id,
      environment: mode,
      secretKey: "webhook_secret",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      keyVersion: enc.keyVersion,
      maskedHint: maskIdentifierHint(newSecret),
      rotatedAt: new Date(),
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      keyVersion: enc.keyVersion,
      maskedHint: maskIdentifierHint(newSecret),
      rotatedAt: new Date(),
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "RAZORPAY_WEBHOOK_SECRET_ROTATED",
      targetType: "ServiceIntegration",
      targetRef: `RAZORPAY:${mode}`,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { environment: mode },
    },
    db,
  );

  return { ok: true, mode, webhookSecret: newSecret, overview: await getIntegrationsOverviewDto(true, db) };
}

/**
 * Non-destructive authenticated Razorpay API connection test (`GET /v1/orders?count=1`).
 * Never creates orders, captures payments, or claims to verify webhook delivery.
 */
export async function testRazorpayConnection(
  mode: IntegrationMode,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; status: "VERIFIED" | "FAILED"; message: string; overview: IntegrationsOverviewDto } | ServiceError> {
  const creds = await resolveRazorpayCredentials(mode, db);
  if (!creds.ok) {
    return { ok: false, status: 422, code: creds.code, message: creds.message };
  }

  let status: "VERIFIED" | "FAILED" = "FAILED";
  let message = "";
  try {
    const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`, "utf8").toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders?count=1", {
      method: "GET",
      headers: { Authorization: `Basic ${authHeader}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      status = "VERIFIED";
      message = `Razorpay ${mode} API authentication succeeded (${creds.source} credentials). Note: webhook delivery is NOT verified by this test.`;
    } else if (res.status === 401 || res.status === 403) {
      message = `Razorpay ${mode} rejected the Key ID / Key Secret (HTTP ${res.status}).`;
    } else {
      message = `Razorpay ${mode} returned unexpected HTTP ${res.status}.`;
    }
  } catch {
    message = `Network error or timeout contacting Razorpay ${mode} API.`;
  }

  await db.serviceIntegration.upsert({
    where: { provider: "RAZORPAY" },
    create: {
      provider: "RAZORPAY",
      isEnabled: false,
      mode: "TEST",
      lastVerifiedAt: status === "VERIFIED" ? new Date() : null,
      lastVerificationStatus: status,
      lastVerificationMessage: message,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      lastVerifiedAt: status === "VERIFIED" ? new Date() : undefined,
      lastVerificationStatus: status,
      lastVerificationMessage: message,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "RAZORPAY_CONNECTION_TESTED",
      targetType: "ServiceIntegration",
      targetRef: `RAZORPAY:${mode}`,
      outcome: status === "VERIFIED" ? "SUCCESS" : "FAILURE",
      correlationId: actor.correlationId,
      metadata: { environment: mode, source: creds.source, status },
    },
    db,
  );

  return { ok: true, status, message, overview: await getIntegrationsOverviewDto(true, db) };
}
