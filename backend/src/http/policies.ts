import "server-only";
import { failure, success } from "@/http/responses";
import { policyBackendEnabled } from "@/services/policies/policies";

export async function policyGet<T>(handler: () => Promise<T | null>): Promise<Response> {
  if (!policyBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Not found");
  }
  try {
    const data = await handler();
    if (data === null) {
      return failure(404, "POLICY_NOT_FOUND", "Policy not found");
    }
    return success(data);
  } catch (error) {
    console.error("[policyGet] Failed:", error);
    return failure(503, "POLICY_UNAVAILABLE", "Policy service is temporarily unavailable.");
  }
}
