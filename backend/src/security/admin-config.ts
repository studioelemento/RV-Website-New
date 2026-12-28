import "server-only";
import { productionAdminEnabled } from "@shared/production-features";
import { createHash } from "node:crypto";
import { adminSecurityDefaults } from "@shared/admin";

const DEV_ONLY_SEED = "rv-brothers-dev-only-nonprod-admin-key-material";

export function isAdminMfaRequired(): boolean {
  return process.env.ADMIN_MFA_REQUIRED === "true";
}

export function adminBackendEnabled(): boolean {
  return productionAdminEnabled() || process.env.NODE_ENV === "development" || process.env.ENABLE_ADMIN_PREVIEW !== "false";
}

export function getAllowedAdminOrigin(): string {
  return (process.env.ADMIN_URL?.trim() || "http://localhost:3002").replace(/\/+$/, "");
}

export function getAdminSessionSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    if (configured.length < 32 || configured.includes("REPLACE_WITH")) {
      throw new Error("ADMIN_SESSION_SECRET (min 32 characters) must be configured in production.");
    }
    return configured;
  }
  return configured.length >= 32
    ? configured
    : createHash("sha256").update(`${DEV_ONLY_SEED}:session`).digest("hex");
}

export function getAdminMfaEncryptionKey(): Buffer {
  const configured = process.env.ADMIN_MFA_ENCRYPTION_KEY?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    if (!/^[0-9a-fA-F]{64}$/.test(configured)) {
      throw new Error("ADMIN_MFA_ENCRYPTION_KEY (64 hex chars / 32 bytes) must be configured in production.");
    }
    return Buffer.from(configured, "hex");
  }
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, "hex");
  }
  return createHash("sha256").update(`${DEV_ONLY_SEED}:mfa-aes-256-gcm`).digest();
}

export function validateAdminSecurityStartupConfig(): void {
  if (process.env.NODE_ENV === "production" && adminBackendEnabled()) {
    getAdminSessionSecret();
    getAdminMfaEncryptionKey();
    const adminUrl = process.env.ADMIN_URL?.trim() ?? "";
    if (!adminUrl.startsWith("https://")) {
      throw new Error("ADMIN_URL must use https:// when admin is enabled in production.");
    }
  }
}

export function adminIdleTimeoutMs(): number {
  const parsed = Number(process.env.ADMIN_SESSION_IDLE_MINUTES?.trim() || "");
  const mins = Number.isInteger(parsed) && parsed >= 5 && parsed <= 240
    ? parsed
    : adminSecurityDefaults.idleTimeoutMinutes;
  return mins * 60_000;
}

export function adminAbsoluteTimeoutMs(): number {
  const parsed = Number(process.env.ADMIN_SESSION_ABSOLUTE_HOURS?.trim() || "");
  const hrs = Number.isInteger(parsed) && parsed >= 1 && parsed <= 72
    ? parsed
    : adminSecurityDefaults.absoluteTimeoutHours;
  return hrs * 60 * 60_000;
}
