import { policyGet } from "@/http/policies";
import { resolveEffectivePolicyBySlug } from "@/services/policies/policies";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  return policyGet(async () => resolveEffectivePolicyBySlug(slug));
}
