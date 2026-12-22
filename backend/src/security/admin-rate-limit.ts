import "server-only";
import { getPrisma } from "@/db/client";
import { checkPersistentRateLimit } from "@/security/persistent-rate-limit";

export async function checkAdminRateLimit(
  scope: string,
  identifier: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now(),
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  const res = await checkPersistentRateLimit(
    {
      namespace: `admin:${scope}`,
      identifier,
      limit: maxRequests,
      windowSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
    },
    getPrisma(),
    new Date(nowMs),
  );
  if (res.allowed) return { allowed: true };
  return { allowed: false, retryAfterSeconds: res.retryAfterSeconds };
}

export async function resetAdminRateLimitForTesting(): Promise<void> {
  await getPrisma().persistentRateLimit.deleteMany({
    where: { namespace: { startsWith: "admin:" } },
  });
}
