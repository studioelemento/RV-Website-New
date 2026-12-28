import "server-only";
import { publicSiteEnabled } from "@shared/production-features";
import { failure, success } from "@/http/responses";

export class ArticleQueryError extends Error {}

export function articleBackendEnabled(): boolean {
  return publicSiteEnabled() || process.env.NODE_ENV === "development" || process.env.ENABLE_INSIGHTS_PREVIEW !== "false";
}

export async function articleGet<T>(query: () => Promise<T | null>) {
  if (!articleBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }
  try {
    const data = await query();
    return data === null ? failure(404, "NOT_FOUND", "Resource not found.") : success(data);
  } catch (error) {
    if (error instanceof ArticleQueryError) {
      return failure(400, "INVALID_QUERY", "Invalid article query parameters.");
    }
    return failure(503, "INSIGHTS_UNAVAILABLE", "Insights content is temporarily unavailable.");
  }
}
