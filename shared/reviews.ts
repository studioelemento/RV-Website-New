export const reviewLimits = {
  displayNameMin: 2,
  displayName: 120,
  email: 254,
  title: 160,
  bodyMin: 10,
  body: 2000,
  captchaToken: 4096,
} as const;

export const reviewRatingLabels: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Excellent",
};

export const reviewPolicyVersion = "preview-pending-owner-approval";
export const maxReviewBodyBytes = 16 * 1024;
export const reviewCaptchaAction = "product_review";

export type ReviewField =
  | "rating"
  | "displayName"
  | "email"
  | "title"
  | "body"
  | "privacyAcknowledged"
  | "captchaToken";

export type ReviewFieldErrors = Partial<Record<ReviewField, string>>;
