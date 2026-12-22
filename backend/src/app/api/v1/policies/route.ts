import { policyGet } from "@/http/policies";
import { listEffectivePolicies } from "@/services/policies/policies";

export const dynamic = "force-dynamic";

export async function GET() {
  return policyGet(async () => ({
    items: await listEffectivePolicies(),
  }));
}
