import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import type { PrismaClient } from "@/generated/prisma/client";

export type AuditDb = Pick<PrismaClient, "adminAuditLog"> | Prisma.TransactionClient;

const FORBIDDEN_KEY_FRAGMENTS = [
  "password",
  "secret",
  "otp",
  "totp",
  "recoverycode",
  "token",
  "cookie",
  "authorization",
  "keyid",
  "keysecret",
  "apikey",
  "credential",
  "webhooksecret",
  "encryptionkey",
];

function isSensitiveMetadataKey(key: string): boolean {
  const lower = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (lower === "code") return true;
  return FORBIDDEN_KEY_FRAGMENTS.some((fragment) => lower.includes(fragment));
}

function sanitizeAuditValue(value: unknown, depth = 0): Prisma.InputJsonValue | null {
  if (value === null || value === undefined) return null;
  if (depth > 4) return "[truncated]";
  if (typeof value === "string") return value.slice(0, 400);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeAuditValue(item, depth + 1) ?? null);
  }
  if (typeof value === "object") {
    const out: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveMetadataKey(k)) {
        out[k] = "[redacted]";
      } else {
        out[k] = sanitizeAuditValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 200);
}

export type RecordAuditInput = {
  adminUserId?: string | null;
  actorEmail?: string | null;
  eventType: string;
  targetType?: string | null;
  targetRef?: string | null;
  outcome: "SUCCESS" | "FAILURE" | "DENIED";
  correlationId?: string | null;
  metadata?: Record<string, unknown> | null;
};

export async function recordAdminAuditEvent(
  input: RecordAuditInput,
  db: AuditDb = getPrisma(),
): Promise<void> {
  const sanitized = input.metadata ? sanitizeAuditValue(input.metadata) : null;
  await db.adminAuditLog.create({
    data: {
      adminUserId: input.adminUserId ?? null,
      actorEmail: input.actorEmail ? input.actorEmail.slice(0, 254).toLowerCase() : null,
      eventType: input.eventType.slice(0, 80),
      targetType: input.targetType ? input.targetType.slice(0, 60) : null,
      targetRef: input.targetRef ? input.targetRef.slice(0, 120) : null,
      outcome: input.outcome,
      correlationId: input.correlationId ? input.correlationId.slice(0, 64) : null,
      metadataJson: sanitized ?? Prisma.JsonNull,
    },
  });
}
