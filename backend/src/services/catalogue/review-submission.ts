import "server-only";
import { createHash } from "node:crypto";
import { reviewCaptchaRequiredFromEnv } from "@shared/review-captcha";
import { reviewCaptchaAction, reviewPolicyVersion } from "@shared/reviews";
import { catalogueProductId } from "@/db/catalogue";
import { persistProductReview } from "@/db/reviews";
import { resolvePrivacyPolicyVersion } from "@/services/policies/policies";
import { verifyCaptchaToken } from "@/security/captcha";
import type { ValidReviewSubmission } from "@/validation/review";

const duplicateWindowMs = 10 * 60_000;

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function submitProductReview(slug: string, review: ValidReviewSubmission) {
  const product = await catalogueProductId(slug);
  if (!product) return { kind: "not_found" } as const;

  if (reviewCaptchaRequiredFromEnv(process.env.ENABLE_REVIEW_CAPTCHA)) {
    const captcha = await verifyCaptchaToken({
      token: review.captchaToken,
      idempotencyKey: review.submissionKey,
      expectedAction: reviewCaptchaAction,
    });
    if (!captcha.ok) {
      if (captcha.reason === "unavailable") return { kind: "captcha_unavailable" } as const;
      if (captcha.reason === "expired_or_reused") return { kind: "captcha_expired" } as const;
      return { kind: "captcha_invalid" } as const;
    }
  }

  const now = new Date();
  const payloadHash = sha256(JSON.stringify({
    productId: product.id,
    rating: review.rating,
    displayName: review.displayName,
    email: review.email,
    title: review.title,
    body: review.body,
  }));
  const duplicateKey = sha256(JSON.stringify([
    product.id,
    review.email,
    review.rating,
    review.title ?? "",
    review.body,
    Math.floor(now.getTime() / duplicateWindowMs),
  ]));

  const privacyPolicyVersion = await resolvePrivacyPolicyVersion(undefined, now) || reviewPolicyVersion;

  const persisted = await persistProductReview({
    productId: product.id,
    displayName: review.displayName,
    email: review.email,
    rating: review.rating,
    title: review.title,
    body: review.body,
    submissionKey: review.submissionKey,
    payloadHash,
    duplicateKey,
    privacyAcknowledgedAt: now,
    privacyPolicyVersion,
  });

  return persisted;
}
