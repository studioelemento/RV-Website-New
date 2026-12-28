import { failure, success } from "./responses";
import { publicSiteEnabled } from "@shared/production-features";

export async function catalogueGet<T>(query: () => Promise<T | null>) {
  if (!publicSiteEnabled() && process.env.NODE_ENV !== "development" && process.env.ENABLE_CATALOGUE_PREVIEW === "false") {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }
  try {
    const data = await query();
    return data === null ? failure(404, "NOT_FOUND", "Resource not found.") : success(data);
  } catch (error) {
    if (error instanceof CatalogueQueryError) return failure(400, "INVALID_QUERY", "Invalid catalogue parameters.");
    return failure(503, "CATALOGUE_UNAVAILABLE", "The catalogue is temporarily unavailable.");
  }
}

export class CatalogueQueryError extends Error {}
