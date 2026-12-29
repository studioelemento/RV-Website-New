import { reviewCaptchaRequiredFromEnv } from "@shared/review-captcha";
import { reviewLimits, type ReviewFieldErrors } from "@shared/reviews";

export type ValidReviewSubmission = {
  submissionKey: string;
  rating: 1 | 2 | 3 | 4 | 5;
  displayName: string;
  email: string;
  title: string | null;
  body: string;
  captchaToken: string;
};

function reviewCaptchaRequired() {
  return reviewCaptchaRequiredFromEnv(process.env.ENABLE_REVIEW_CAPTCHA);
}

type ValidationResult =
  | { ok: true; data: ValidReviewSubmission }
  | { ok: false; fields?: ReviewFieldErrors };

const submissionKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const htmlTagPattern = /<\/?[a-z!][^>]*>/i;
const controlCharPattern = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const allowedKeys = new Set([
  "submissionKey",
  "rating",
  "displayName",
  "email",
  "title",
  "body",
  "privacyAcknowledged",
  "captchaToken",
  "website",
]);

function hasDisallowedKeys(raw: Record<string, unknown>) {
  return Object.keys(raw).some(key => !allowedKeys.has(key));
}

export function validateReviewSubmission(input: unknown): ValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false };
  const raw = input as Record<string, unknown>;

  if (hasDisallowedKeys(raw)) return { ok: false };

  const { submissionKey } = raw;
  if (
    typeof submissionKey !== "string"
    || !submissionKeyPattern.test(submissionKey)
    || (raw.website !== undefined && raw.website !== "")
  ) {
    return { ok: false };
  }

  const fields: ReviewFieldErrors = {};

  const ratingRaw = raw.rating;
  const rating = typeof ratingRaw === "number" && Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5
    ? (ratingRaw as 1 | 2 | 3 | 4 | 5)
    : null;
  if (!rating) fields.rating = "Select a star rating from 1 to 5.";

  function readText(
    field: "displayName" | "email" | "title" | "body",
    label: string,
    maxLength: number,
    options: { required?: boolean; minLength?: number; multiline?: boolean } = {},
  ) {
    const { required = true, minLength = 0, multiline = false } = options;
    const original = raw[field];
    if (original !== undefined && typeof original !== "string") {
      fields[field] = `Enter ${label} as text.`;
      return "";
    }
    const trimmed = typeof original === "string" ? original.trim() : "";
    const normalised = multiline ? trimmed.replace(/\r\n/g, "\n") : trimmed.replace(/\s+/g, " ");
    if (required && !normalised) {
      fields[field] = `Enter ${label}.`;
    } else if (normalised && minLength > 0 && normalised.length < minLength) {
      fields[field] = `Enter at least ${minLength} characters for ${label}.`;
    } else if (normalised.length > maxLength) {
      fields[field] = `Use ${maxLength} characters or fewer.`;
    } else if (normalised && (htmlTagPattern.test(normalised) || controlCharPattern.test(normalised) || (!multiline && /[\r\n]/.test(trimmed)))) {
      fields[field] = `Enter plain text without HTML tags for ${label}.`;
    }
    return normalised;
  }

  const displayName = readText("displayName", "your name", reviewLimits.displayName, {
    required: true,
    minLength: reviewLimits.displayNameMin,
  });
  const email = readText("email", "your email address", reviewLimits.email, { required: true }).toLowerCase();
  const title = readText("title", "a review title", reviewLimits.title, { required: false });
  const body = readText("body", "your review", reviewLimits.body, {
    required: true,
    minLength: reviewLimits.bodyMin,
    multiline: true,
  });

  if (!fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fields.email = "Enter a valid email address.";
  }

  if (raw.privacyAcknowledged !== true) {
    fields.privacyAcknowledged = "Acknowledge the privacy policy to continue.";
  }

  const captchaRaw = raw.captchaToken;
  const captchaToken = typeof captchaRaw === "string" ? captchaRaw.trim() : "";
  if (reviewCaptchaRequired()) {
    if (!captchaToken || captchaToken.length > reviewLimits.captchaToken || controlCharPattern.test(captchaToken)) {
      fields.captchaToken = "Complete the security verification check to continue.";
    }
  } else if (captchaToken && (captchaToken.length > reviewLimits.captchaToken || controlCharPattern.test(captchaToken))) {
    fields.captchaToken = "Invalid security verification token.";
  }

  if (!rating || Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }

  return {
    ok: true,
    data: {
      submissionKey: submissionKey.toLowerCase(),
      rating,
      displayName,
      email,
      title: title || null,
      body,
      captchaToken,
    },
  };
}
