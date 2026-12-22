import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { adminSecurityDefaults } from "@shared/admin";
import { getAdminMfaEncryptionKey, getAdminSessionSecret } from "./admin-config";

const scryptAsync = promisify(scrypt);
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export async function hashAdminPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$v1$${salt}$${derived.toString("hex")}`;
}

export async function verifyAdminPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "scrypt" || parts[1] !== "v1") return false;
  const [, , salt, hexKey] = parts;
  if (!salt || !hexKey) return false;
  try {
    const expected = Buffer.from(hexKey, "hex");
    const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
    return expected.length === derived.length && timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

export function generateOpaqueAdminToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashAdminToken(rawToken: string): string {
  return createHmac("sha256", getAdminSessionSecret()).update(rawToken).digest("hex");
}

export function generateBase32Secret(byteLength = 20): string {
  const bytes = randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function buildTotpUri(email: string, issuer: string, base32Secret: string): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret: base32Secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function computeTotpStep(nowMs = Date.now()): number {
  return Math.floor(nowMs / 1000 / 30);
}

export function generateTotpForStep(base32Secret: string, step: number): string {
  const key = decodeBase32(base32Secret);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step), 0);
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const codeInt =
    ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  return String(codeInt % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(
  base32Secret: string,
  submittedCode: string,
  lastUsedStep: bigint | null,
  nowMs = Date.now(),
): { valid: true; matchedStep: bigint } | { valid: false; replayed: boolean } {
  const normalized = submittedCode.trim();
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, replayed: false };
  }
  const currentStep = computeTotpStep(nowMs);
  for (const offset of [-1, 0, 1]) {
    const candidateStep = currentStep + offset;
    if (candidateStep < 0) continue;
    const expected = generateTotpForStep(base32Secret, candidateStep);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) {
      const stepBig = BigInt(candidateStep);
      if (lastUsedStep !== null && stepBig <= lastUsedStep) {
        return { valid: false, replayed: true };
      }
      return { valid: true, matchedStep: stepBig };
    }
  }
  return { valid: false, replayed: false };
}

export function encryptMfaSecret(base32Secret: string): {
  encryptedSecret: string;
  encryptionIv: string;
  encryptionTag: string;
} {
  const key = getAdminMfaEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(base32Secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    encryptedSecret: encrypted.toString("base64"),
    encryptionIv: iv.toString("base64"),
    encryptionTag: tag.toString("base64"),
  };
}

export function decryptMfaSecret(
  encryptedSecret: string,
  encryptionIv: string,
  encryptionTag: string,
): string {
  const key = getAdminMfaEncryptionKey();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encryptionIv, "base64"));
  decipher.setAuthTag(Buffer.from(encryptionTag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedSecret, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function generateRecoveryCodes(count = adminSecurityDefaults.recoveryCodeCount): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(8);
    let raw = "";
    for (let j = 0; j < 8; j++) {
      raw += RECOVERY_ALPHABET[bytes[j] % RECOVERY_ALPHABET.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashRecoveryCode(rawCode: string): string {
  const normalized = normalizeRecoveryCode(rawCode);
  return createHmac("sha256", getAdminSessionSecret())
    .update(`recovery:${normalized}`)
    .digest("hex");
}
