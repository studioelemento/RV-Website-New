import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const DEV_ONLY_SEED = "rv-brothers-dev-only-nonprod-integration-key-material";
export const CURRENT_INTEGRATION_KEY_VERSION = 1;

export type EncryptedSecretPayload = {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: number;
};

export function isIntegrationEncryptionKeyExplicitlyConfigured(): boolean {
  const raw = process.env.INTEGRATION_ENCRYPTION_KEY?.trim() ?? "";
  return /^[0-9a-fA-F]{64}$/.test(raw);
}

function getPrimaryKey(): Buffer {
  const raw = process.env.INTEGRATION_ENCRYPTION_KEY?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
      throw new Error(
        "INTEGRATION_ENCRYPTION_KEY (64 hex chars / 32 bytes) must be configured in production.",
      );
    }
    return Buffer.from(raw, "hex");
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  return createHash("sha256").update(`${DEV_ONLY_SEED}:aes-256-gcm`).digest();
}

function getPreviousKey(): Buffer | null {
  const raw = process.env.INTEGRATION_ENCRYPTION_KEY_PREVIOUS?.trim() ?? "";
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  return null;
}

/**
 * Encrypts a sensitive integration secret using authenticated AES-256-GCM
 * with a unique 12-byte random nonce per write and versioned key metadata.
 */
export function encryptIntegrationSecret(plaintext: string): EncryptedSecretPayload {
  const key = getPrimaryKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyVersion: CURRENT_INTEGRATION_KEY_VERSION,
  };
}

/**
 * Decrypts a stored AES-256-GCM secret payload.
 * Tries the current master key first, then optional INTEGRATION_ENCRYPTION_KEY_PREVIOUS
 * during planned key rotation. Fails closed by throwing on tampered or unreadable data.
 */
export function decryptIntegrationSecret(payload: EncryptedSecretPayload): string {
  const keysToTry = [getPrimaryKey()];
  const prev = getPreviousKey();
  if (prev) keysToTry.push(prev);

  const iv = Buffer.from(payload.iv, "base64");
  const authTag = Buffer.from(payload.authTag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");

  for (const key of keysToTry) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString("utf8");
    } catch {
      // try next key
    }
  }
  throw new Error("INTEGRATION_SECRET_DECRYPTION_FAILED");
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString("base64url")}`;
}
