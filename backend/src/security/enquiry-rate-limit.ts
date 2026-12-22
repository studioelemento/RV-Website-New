import "server-only";
import { checkPersistentRateLimit, getTrustedClientIp } from "@/security/persistent-rate-limit";
import { getPrisma } from "@/db/client";

const windowSeconds = 60;
const maxSubmissions = 20;

export async function enquiryRateLimit(request?: Request, now = Date.now()): Promise<number> {
  const identifier = request ? getTrustedClientIp(request) : "global";
  const res = await checkPersistentRateLimit(
    { namespace: "public:enquiries", identifier, limit: maxSubmissions, windowSeconds },
    getPrisma(),
    new Date(now),
  );
  return res.allowed ? 0 : res.retryAfterSeconds;
}
