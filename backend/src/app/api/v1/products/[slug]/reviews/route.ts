import { maxReviewBodyBytes } from "@shared/reviews";
import { publicSiteEnabled } from "@shared/production-features";
import { readBoundedJson } from "@shared/http-json";
import { catalogueGet, CatalogueQueryError } from "@/http/catalogue";
import { failure, success } from "@/http/responses";
import { reviewRateLimit } from "@/security/review-rate-limit";
import { listCatalogueReviews } from "@/services/catalogue/catalogue";
import { submitProductReview } from "@/services/catalogue/review-submission";
import { reviewQuery, validSlug } from "@/validation/catalogue";
import { validateReviewSubmission } from "@/validation/review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return catalogueGet(async () => {
    const { slug } = await params;
    if (!validSlug(slug)) throw new CatalogueQueryError();
    const query = reviewQuery(new URL(request.url).searchParams);
    if (!query) throw new CatalogueQueryError();
    return listCatalogueReviews(slug, query);
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!publicSiteEnabled() && process.env.NODE_ENV !== "development" && process.env.ENABLE_REVIEW_PREVIEW !== "true") {
    return failure(404, "NOT_FOUND", "Resource not found.");
  }

  const origin = request.headers.get("origin");
  if (!process.env.WEBSITE_URL || origin !== process.env.WEBSITE_URL) {
    return failure(403, "ORIGIN_NOT_ALLOWED", "The request origin is not allowed.");
  }

  const { slug } = await params;
  if (!validSlug(slug)) {
    return failure(404, "NOT_FOUND", "Product not found.");
  }

  const retryAfter = await reviewRateLimit(request);
  if (retryAfter) {
    const response = failure(429, "RATE_LIMITED", "Too many review submissions. Please wait a minute and try again.");
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  const body = await readBoundedJson(request, maxReviewBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateReviewSubmission(body.data);
  if (!validated.ok) {
    return failure(
      422,
      "INVALID_REVIEW",
      validated.fields ? "Review the highlighted fields and try again." : "The review submission could not be accepted.",
      validated.fields,
    );
  }

  try {
    const result = await submitProductReview(slug, validated.data);
    if (result.kind === "not_found") {
      return failure(404, "NOT_FOUND", "Product not found.");
    }
    if (result.kind === "captcha_unavailable") {
      return failure(503, "CAPTCHA_UNAVAILABLE", "Security verification is temporarily unavailable. Please try again.");
    }
    if (result.kind === "captcha_expired") {
      return failure(
        422,
        "CAPTCHA_EXPIRED",
        "Your security verification expired. Please complete the check again.",
        { captchaToken: "Verification expired or was already used. Please complete the check again." },
      );
    }
    if (result.kind === "captcha_invalid") {
      return failure(
        422,
        "CAPTCHA_INVALID",
        "Security verification failed. Please complete the check and try again.",
        { captchaToken: "Please complete the security verification check and try again." },
      );
    }
    if (result.kind === "duplicate") {
      return failure(409, "DUPLICATE_REVIEW", "A matching review was already submitted recently. Please wait before trying again.");
    }

    return success({ submitted: true, status: "PENDING" }, result.kind === "created" ? 201 : 200);
  } catch {
    return failure(503, "REVIEW_UNAVAILABLE", "We couldn’t save your review right now. Please try again.");
  }
}
