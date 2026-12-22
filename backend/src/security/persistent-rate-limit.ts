import "server-only";
import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";

/**
 * Extracts client IP safely. Only trusts X-Forwarded-For / X-Real-IP when
 * TRUST_PROXY_HEADERS === "true" is explicitly set for a verified reverse proxy.
 */
export function getTrustedClientIp(request: Request): string {
  if (process.env.TRUST_PROXY_HEADERS === "true") {
    const xff = request.headers.get("x-forwarded-for");
    if (xff) {
      const first = xff.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const xri = request.headers.get("x-real-ip")?.trim();
    if (xri) return xri.slice(0, 64);
  }
  return "local-unproxied";
}

function hashBucketKey(namespace: string, identifier: string): string {
  const salt = process.env.RATE_LIMIT_SALT?.trim() || "rvb-persistent-rl-v1";
  return createHash("sha256")
    .update(`${salt}:${namespace}:${identifier.trim().toLowerCase()}`)
    .digest("hex");
}

export type RateLimitCheckResult =
  | { allowed: true; remaining: number; resetAt: Date }
  | { allowed: false; retryAfterSeconds: number; resetAt: Date };

/**
 * Atomic, concurrency-safe MySQL/MariaDB database-backed rate limiter (no Redis required).
 * Uses privacy-hashed SHA-256 bucket keys with bounded retention (`expiresAt`).
 */
export async function checkPersistentRateLimit(
  params: {
    namespace: string;
    identifier: string;
    limit: number;
    windowSeconds: number;
  },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<RateLimitCheckResult> {
  const bucketKey = hashBucketKey(params.namespace, params.identifier);
  const windowMs = Math.max(1, params.windowSeconds) * 1000;
  const expiresAt = new Date(now.getTime() + windowMs);
  const ns = params.namespace.slice(0, 60);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    // 1. Try atomic increment if an active window already exists with capacity
    const incremented = await db.persistentRateLimit.updateMany({
      where: {
        bucketKey,
        expiresAt: { gt: now },
        count: { lt: params.limit },
      },
      data: { count: { increment: 1 } },
    });
    if (incremented.count === 1) {
      const row = await db.persistentRateLimit.findUnique({
        where: { bucketKey },
        select: { count: true, expiresAt: true },
      });
      return {
        allowed: true,
        remaining: Math.max(0, params.limit - (row?.count ?? 1)),
        resetAt: row?.expiresAt ?? expiresAt,
      };
    }

    // 2. Check existing row: either active-and-exhausted, expired, or missing
    const existing = await db.persistentRateLimit.findUnique({
      where: { bucketKey },
      select: { count: true, expiresAt: true },
    });

    if (existing && existing.expiresAt > now) {
      // Strictly exhausted for the active window
      if (existing.count >= params.limit) {
        const retryAfterSeconds = Math.max(1, Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 1000));
        return {
          allowed: false,
          retryAfterSeconds,
          resetAt: existing.expiresAt,
        };
      }
      // Race: another writer incremented between step 1 and step 2 — retry loop
      continue;
    }

    if (existing && existing.expiresAt <= now) {
      // Atomic expired-window reset so only one concurrent caller resets to 1
      const reset = await db.persistentRateLimit.updateMany({
        where: { bucketKey, expiresAt: { lte: now } },
        data: { namespace: ns, windowStart: now, count: 1, expiresAt },
      });
      if (reset.count === 1) {
        return {
          allowed: true,
          remaining: Math.max(0, params.limit - 1),
          resetAt: expiresAt,
        };
      }
      continue;
    }

    // 3. No row exists — insert atomically (handle concurrent P2002 gracefully)
    try {
      await db.persistentRateLimit.create({
        data: { bucketKey, namespace: ns, windowStart: now, count: 1, expiresAt },
      });
      return {
        allowed: true,
        remaining: Math.max(0, params.limit - 1),
        resetAt: expiresAt,
      };
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        continue;
      }
      throw err;
    }
  }

  // Fail closed under extreme contention
  return { allowed: false, retryAfterSeconds: 1, resetAt: new Date(now.getTime() + 1000) };
}

export async function cleanupExpiredRateLimits(
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ deletedCount: number }> {
  const res = await db.persistentRateLimit.deleteMany({
    where: { expiresAt: { lte: now } },
  });
  return { deletedCount: res.count };
}
