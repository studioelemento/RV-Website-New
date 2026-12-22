import "server-only";
import { checkPersistentRateLimit, getTrustedClientIp } from "@/security/persistent-rate-limit";
import { getPrisma } from "@/db/client";

const windowSeconds = 60;
const maxMutations = 60;

export async function cartRateLimit(request?: Request, now = Date.now()): Promise<number> {
  const identifier = request ? getTrustedClientIp(request) : "global";
  const res = await checkPersistentRateLimit(
    { namespace: "public:cart", identifier, limit: maxMutations, windowSeconds },
    getPrisma(),
    new Date(now),
  );
  return res.allowed ? 0 : res.retryAfterSeconds;
}
