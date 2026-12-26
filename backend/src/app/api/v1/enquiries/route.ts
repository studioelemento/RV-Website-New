import { maxEnquiryBodyBytes } from "@shared/enquiries";
import { publicSiteEnabled } from "@shared/production-features";
import { readBoundedJson } from "@shared/http-json";
import { enquiryRateLimit } from "@/security/enquiry-rate-limit";
import { failure, success } from "@/http/responses";
import { validateEnquiry } from "@/validation/enquiry";
import { submitEnquiry } from "@/services/enquiries";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!publicSiteEnabled() && process.env.NODE_ENV !== "development" && process.env.ENABLE_ENQUIRY_PREVIEW !== "true") {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }

  const origin = request.headers.get("origin");
  if (!process.env.WEBSITE_URL || origin !== process.env.WEBSITE_URL) {
    return failure(403, "ORIGIN_NOT_ALLOWED", "The request origin is not allowed.");
  }

  const retryAfter = await enquiryRateLimit(request);
  if (retryAfter) {
    const response = failure(429, "RATE_LIMITED", "Too many enquiries. Please wait a minute and try again.");
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  const body = await readBoundedJson(request, maxEnquiryBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateEnquiry(body.data);
  if (!validated.ok) {
    return failure(422, "INVALID_ENQUIRY", validated.fields
      ? "Review the highlighted fields and try again."
      : "The enquiry could not be accepted.", validated.fields);
  }

  try {
    const result = await submitEnquiry(validated.data);
    if (result.kind === "duplicate") {
      return failure(409, "DUPLICATE_ENQUIRY", "This enquiry may already have been submitted. Please wait before trying again.");
    }
    return success({ reference: result.reference }, result.kind === "created" ? 201 : 200);
  } catch {
    return failure(503, "ENQUIRY_UNAVAILABLE", "We couldn’t save your enquiry. Please try again.");
  }
}
