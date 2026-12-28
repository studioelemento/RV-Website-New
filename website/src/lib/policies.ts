import "server-only";
import { publicSiteEnabled } from "@shared/production-features";
import { cache } from "react";
import type { PublicPolicyDocument } from "@shared/policies";
import { apiGetResult } from "./api";

export function policiesFunctionalityEnabled(): boolean {
  return (
    publicSiteEnabled() || process.env.NODE_ENV === "development"
    || (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_POLICY_PREVIEW !== "false")
  );
}

export type PolicyResult =
  | { status: "ok"; policy: PublicPolicyDocument }
  | { status: "not_found" }
  | { status: "unavailable" };

export const getPolicyBySlug = cache(async (slug: string): Promise<PolicyResult> => {
  if (!policiesFunctionalityEnabled()) return { status: "not_found" };
  const result = await apiGetResult(`/api/v1/policies/${encodeURIComponent(slug)}`);
  if (!result.ok) {
    return result.status === 404 ? { status: "not_found" } : { status: "unavailable" };
  }
  const payload = result.data as { ok?: boolean; data?: PublicPolicyDocument };
  if (payload?.ok !== true || !payload.data || typeof payload.data.contentHtml !== "string") {
    return { status: "unavailable" };
  }
  return { status: "ok", policy: payload.data };
});
