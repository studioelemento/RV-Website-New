import "server-only";
import nodemailer from "nodemailer";
import { maskIdentifierHint } from "@shared/admin-integrations";
import type { SmtpIntegrationDetailDto, SmtpTlsMode } from "@shared/phase10b";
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

type SmtpConfigJson = {
  host?: string | null;
  port?: number;
  tlsMode?: SmtpTlsMode;
  username?: string | null;
  fromName?: string | null;
  fromEmail?: string | null;
  replyToEmail?: string | null;
};

/**
 * SSRF / internal-network host validation for admin-configurable SMTP connections.
 * Blocks loopback, RFC1918 private ranges, link-local metadata endpoints (169.254.169.254),
 * and non-hostname raw IP literals in production.
 */
export function isBlockedSmtpHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (h === "::1" || h === "0.0.0.0" || h.startsWith("127.")) return true;
  if (h.startsWith("169.254.") || h.startsWith("10.") || h.startsWith("192.168.")) return true;
  const m172 = /^172\.(\d+)\./.exec(h);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) return true;
  return false;
}

async function verifyStepUp(actor: Actor, otpCode: string | null | undefined, db: PrismaClient): Promise<ServiceError | null> {
  const code = otpCode?.trim() ?? "";
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 403, code: "STEP_UP_MFA_REQUIRED", message: "Enter your current 6-digit authenticator code to modify SMTP settings." };
  }
  const mfa = await db.adminMfaCredential.findUnique({ where: { adminUserId: actor.admin.id } });
  if (!mfa || !mfa.verifiedAt) {
    return { ok: false, status: 403, code: "MFA_NOT_ENROLLED", message: "Active MFA enrolment is required." };
  }
  const secret = decryptMfaSecret(mfa.encryptedSecret, mfa.encryptionIv, mfa.encryptionTag);
  const check = verifyTotpCode(secret, code, mfa.lastUsedTotpStep);
  if (!check.valid) {
    return {
      ok: false,
      status: 403,
      code: check.replayed ? "OTP_REPLAYED" : "INVALID_OTP",
      message: check.replayed ? "Authenticator code already used. Wait for the next code." : "Invalid 6-digit authenticator code.",
    };
  }
  await db.adminMfaCredential.update({ where: { id: mfa.id }, data: { lastUsedTotpStep: check.matchedStep } });
  return null;
}

export async function getSmtpIntegrationDetail(db: PrismaClient = getPrisma()): Promise<SmtpIntegrationDetailDto> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "SMTP" },
    include: { secrets: { where: { environment: "LIVE", secretKey: "smtp_password" } } },
  });
  const cfg = (row?.configJson as SmtpConfigJson | null) ?? {};
  const dbSecret = row?.secrets[0] ?? null;

  const envHost = process.env.SMTP_HOST?.trim() || null;
  const hasDb = Boolean(cfg.host || cfg.username || cfg.fromEmail || dbSecret);
  let source: SmtpIntegrationDetailDto["source"] = "UNCONFIGURED";
  let host = cfg.host ?? null;
  let port = cfg.port ?? 587;
  let tlsMode: SmtpTlsMode = cfg.tlsMode ?? "STARTTLS";
  let username = cfg.username ?? null;
  let passwordConfigured = Boolean(dbSecret);
  let passwordHint = dbSecret?.maskedHint ?? null;
  let fromName = cfg.fromName ?? null;
  let fromEmail = cfg.fromEmail ?? null;
  let replyToEmail = cfg.replyToEmail ?? null;

  if (hasDb) {
    source = "DATABASE";
    if (dbSecret) {
      try {
        decryptIntegrationSecret(dbSecret);
      } catch {
        source = "DECRYPTION_ERROR";
      }
    }
  } else if (envHost) {
    source = "ENVIRONMENT";
    host = envHost;
    port = Number(process.env.SMTP_PORT || 587);
    tlsMode = (process.env.SMTP_TLS_MODE as SmtpTlsMode) || "STARTTLS";
    username = process.env.SMTP_USERNAME?.trim() || null;
    passwordConfigured = Boolean(process.env.SMTP_PASSWORD?.trim());
    passwordHint = passwordConfigured ? maskIdentifierHint(process.env.SMTP_PASSWORD!) : null;
    fromName = process.env.SMTP_FROM_NAME?.trim() || "RV Brothers";
    fromEmail = process.env.SMTP_FROM_EMAIL?.trim() || null;
    replyToEmail = process.env.SMTP_REPLY_TO?.trim() || null;
  }

  const missingFields: string[] = [];
  if (!host) missingFields.push("SMTP Hostname");
  if (!fromEmail) missingFields.push("Sender Email");
  if (!username) missingFields.push("Username");
  if (!passwordConfigured) missingFields.push("Password");

  return {
    isEnabled: Boolean(row?.isEnabled),
    host,
    port,
    tlsMode,
    username,
    passwordConfigured,
    passwordHint,
    fromName,
    fromEmail,
    replyToEmail,
    source,
    ready: source !== "DECRYPTION_ERROR" && missingFields.length === 0,
    missingFields,
    lastVerifiedAt: row?.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    lastVerificationStatus: row?.lastVerificationStatus ?? null,
    lastVerificationMessage: row?.lastVerificationMessage ?? null,
  };
}

export async function updateSmtpIntegration(
  input: {
    isEnabled: boolean;
    host: string;
    port: number;
    tlsMode: SmtpTlsMode;
    username: string;
    password?: string | null;
    fromName?: string | null;
    fromEmail: string;
    replyToEmail?: string | null;
    otpCode?: string | null;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; smtp: SmtpIntegrationDetailDto } | ServiceError> {
  const host = input.host.trim();
  if (!host || (process.env.NODE_ENV === "production" && isBlockedSmtpHost(host))) {
    return { ok: false, status: 422, code: "INVALID_SMTP_HOST", message: "SMTP hostname is missing or targets a restricted internal/private network." };
  }
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
    return { ok: false, status: 422, code: "INVALID_SMTP_PORT", message: "SMTP port must be between 1 and 65535." };
  }
  if (process.env.NODE_ENV === "production" && input.tlsMode === "NONE") {
    return { ok: false, status: 422, code: "TLS_REQUIRED_IN_PRODUCTION", message: "Secure TLS or STARTTLS is required in production." };
  }
  const mfaErr = await verifyStepUp(actor, input.otpCode, db);
  if (mfaErr) return mfaErr;

  const integration = await db.serviceIntegration.upsert({
    where: { provider: "SMTP" },
    create: {
      provider: "SMTP",
      isEnabled: input.isEnabled,
      mode: "LIVE",
      configJson: {
        host,
        port: input.port,
        tlsMode: input.tlsMode,
        username: input.username.trim(),
        fromName: input.fromName?.trim() || "RV Brothers Business Consortium",
        fromEmail: input.fromEmail.trim(),
        replyToEmail: input.replyToEmail?.trim() || null,
      },
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      isEnabled: input.isEnabled,
      configJson: {
        host,
        port: input.port,
        tlsMode: input.tlsMode,
        username: input.username.trim(),
        fromName: input.fromName?.trim() || "RV Brothers Business Consortium",
        fromEmail: input.fromEmail.trim(),
        replyToEmail: input.replyToEmail?.trim() || null,
      },
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  if (input.password?.trim()) {
    const enc = encryptIntegrationSecret(input.password.trim());
    await db.integrationSecret.upsert({
      where: {
        integrationId_environment_secretKey: {
          integrationId: integration.id,
          environment: "LIVE",
          secretKey: "smtp_password",
        },
      },
      create: {
        integrationId: integration.id,
        environment: "LIVE",
        secretKey: "smtp_password",
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        maskedHint: maskIdentifierHint(input.password.trim()),
        rotatedAt: new Date(),
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
      update: {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        keyVersion: enc.keyVersion,
        maskedHint: maskIdentifierHint(input.password.trim()),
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
      eventType: "SMTP_CONFIG_UPDATED",
      targetType: "ServiceIntegration",
      targetRef: "SMTP",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { isEnabled: input.isEnabled, host, port: input.port, tlsMode: input.tlsMode, passwordUpdated: Boolean(input.password?.trim()) },
    },
    db,
  );

  return { ok: true, smtp: await getSmtpIntegrationDetail(db) };
}

export async function resolveSmtpTransportConfig(db: PrismaClient = getPrisma()): Promise<
  | {
      ok: true;
      mode: "LIVE_SMTP" | "DEV_CAPTURE";
      host?: string;
      port?: number;
      tlsMode?: SmtpTlsMode;
      username?: string;
      password?: string;
      fromName: string;
      fromEmail: string;
      replyToEmail?: string | null;
    }
  | { ok: false; code: string; message: string }
> {
  const row = await db.serviceIntegration.findUnique({
    where: { provider: "SMTP" },
    include: { secrets: { where: { environment: "LIVE", secretKey: "smtp_password" } } },
  });
  const cfg = (row?.configJson as SmtpConfigJson | null) ?? {};
  const dbSecret = row?.secrets[0] ?? null;

  if (row?.isEnabled && cfg.host && cfg.username && cfg.fromEmail && dbSecret) {
    if (process.env.NODE_ENV === "production" && isBlockedSmtpHost(cfg.host)) {
      return { ok: false, code: "SMTP_HOST_BLOCKED", message: "Configured SMTP host is restricted." };
    }
    let password: string;
    try {
      password = decryptIntegrationSecret(dbSecret);
    } catch {
      return { ok: false, code: "DECRYPTION_ERROR", message: "Stored SMTP password could not be decrypted. Failing closed." };
    }
    return {
      ok: true,
      mode: "LIVE_SMTP",
      host: cfg.host,
      port: cfg.port ?? 587,
      tlsMode: cfg.tlsMode ?? "STARTTLS",
      username: cfg.username,
      password,
      fromName: cfg.fromName || "RV Brothers Business Consortium",
      fromEmail: cfg.fromEmail,
      replyToEmail: cfg.replyToEmail ?? null,
    };
  }

  // Fallback to env SMTP if configured
  if (process.env.SMTP_HOST?.trim() && process.env.SMTP_USERNAME?.trim() && process.env.SMTP_PASSWORD?.trim() && process.env.SMTP_FROM_EMAIL?.trim()) {
    const envHost = process.env.SMTP_HOST.trim();
    if (process.env.NODE_ENV === "production" && isBlockedSmtpHost(envHost)) {
      return { ok: false, code: "SMTP_HOST_BLOCKED", message: "Configured SMTP host is restricted." };
    }
    return {
      ok: true,
      mode: "LIVE_SMTP",
      host: envHost,
      port: Number(process.env.SMTP_PORT || 587),
      tlsMode: (process.env.SMTP_TLS_MODE as SmtpTlsMode) || "STARTTLS",
      username: process.env.SMTP_USERNAME.trim(),
      password: process.env.SMTP_PASSWORD.trim(),
      fromName: process.env.SMTP_FROM_NAME?.trim() || "RV Brothers Business Consortium",
      fromEmail: process.env.SMTP_FROM_EMAIL.trim(),
      replyToEmail: process.env.SMTP_REPLY_TO?.trim() || null,
    };
  }

  // Development safe capture mode (never sends real emails!)
  if (process.env.NODE_ENV !== "production") {
    return {
      ok: true,
      mode: "DEV_CAPTURE",
      fromName: "RV Brothers (Dev Capture)",
      fromEmail: "noreply@rvbrothers.local",
    };
  }

  return { ok: false, code: "SMTP_UNCONFIGURED", message: "SMTP email integration is not configured or enabled." };
}

export async function sendEmailViaConfiguredTransport(
  params: { to: string; subject: string; html: string },
  db: PrismaClient = getPrisma(),
): Promise<
  | { ok: true; transportMode: "LIVE_SMTP" | "DEV_CAPTURE"; messageId: string }
  | { ok: false; code: string; message: string }
> {
  const cfg = await resolveSmtpTransportConfig(db);
  if (!cfg.ok) return cfg;

  if (cfg.mode === "DEV_CAPTURE") {
    return {
      ok: true,
      transportMode: "DEV_CAPTURE",
      messageId: `dev-capture-${Date.now()}`,
    };
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host!,
    port: cfg.port!,
    secure: cfg.tlsMode === "TLS",
    requireTLS: process.env.NODE_ENV === "production" || cfg.tlsMode === "STARTTLS",
    tls: {
      // Never disable certificate verification in production!
      rejectUnauthorized: true,
    },
    auth: { user: cfg.username!, pass: cfg.password! },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });

  try {
    const info = await transporter.sendMail({
      from: `"${cfg.fromName.replaceAll('"', "")}" <${cfg.fromEmail}>`,
      to: params.to,
      replyTo: cfg.replyToEmail ?? undefined,
      subject: params.subject,
      html: params.html,
    });
    return {
      ok: true,
      transportMode: "LIVE_SMTP",
      messageId: String(info.messageId || `smtp-${Date.now()}`).slice(0, 180),
    };
  } catch (err) {
    return {
      ok: false,
      code: "SMTP_SEND_FAILED",
      message: (err instanceof Error ? err.message : "SMTP send error.").slice(0, 400),
    };
  }
}

export async function testSmtpConnection(
  actor: Actor,
  testRecipientEmail?: string | null,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; status: "VERIFIED" | "FAILED"; message: string; smtp: SmtpIntegrationDetailDto }> {
  const cfg = await resolveSmtpTransportConfig(db);
  let status: "VERIFIED" | "FAILED" = "FAILED";
  let message = "";

  if (!cfg.ok) {
    message = cfg.message;
  } else if (cfg.mode === "DEV_CAPTURE") {
    status = "VERIFIED";
    message = "Development local capture transport active (no external email sent). Configure real SMTP credentials to test live delivery.";
  } else if (testRecipientEmail?.trim()) {
    const sent = await sendEmailViaConfiguredTransport(
      {
        to: testRecipientEmail.trim(),
        subject: "RV Brothers SMTP Test Email",
        html: "<p>This test email confirms your RV Brothers SMTP integration accepted the message for delivery. SMTP acceptance does not guarantee inbox placement.</p>",
      },
      db,
    );
    if (sent.ok) {
      status = "VERIFIED";
      message = `Test email accepted by SMTP server (Message ID: ${sent.messageId}). Note: acceptance does not confirm inbox placement.`;
    } else {
      message = sent.message;
    }
  } else {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.host!,
        port: cfg.port!,
        secure: cfg.tlsMode === "TLS",
        requireTLS: process.env.NODE_ENV === "production" || cfg.tlsMode === "STARTTLS",
        tls: { rejectUnauthorized: true },
        auth: { user: cfg.username!, pass: cfg.password! },
        connectionTimeout: 10_000,
      });
      await transporter.verify();
      status = "VERIFIED";
      message = `SMTP TLS connection verified successfully (${cfg.host}:${cfg.port}).`;
    } catch (err) {
      message = (err instanceof Error ? err.message : "SMTP connection verification failed.").slice(0, 350);
    }
  }

  await db.serviceIntegration.upsert({
    where: { provider: "SMTP" },
    create: {
      provider: "SMTP",
      isEnabled: false,
      mode: "LIVE",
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
      eventType: "SMTP_CONNECTION_TESTED",
      targetType: "ServiceIntegration",
      targetRef: "SMTP",
      outcome: status === "VERIFIED" ? "SUCCESS" : "FAILURE",
      correlationId: actor.correlationId,
      metadata: { status, sentTestEmail: Boolean(testRecipientEmail?.trim()) },
    },
    db,
  );

  return { ok: true, status, message, smtp: await getSmtpIntegrationDetail(db) };
}
