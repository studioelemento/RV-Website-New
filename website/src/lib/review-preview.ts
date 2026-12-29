import "server-only";
import { reviewCaptchaRequiredFromEnv } from "@shared/review-captcha";
import { publicSiteEnabled } from "@shared/production-features";

export type CaptchaClientConfig = {
  provider: "turnstile";
  siteKey: string;
  /** Feature flag: CAPTCHA is required for review submit. */
  enabled: boolean;
  /** Valid public site key is present when enabled. */
  configured: boolean;
};

export function reviewSubmissionEnabled() {
  return publicSiteEnabled() || process.env.NODE_ENV === "development"
    || (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_REVIEW_PREVIEW !== "false");
}

export function getCaptchaClientConfig(): CaptchaClientConfig {
  const enabled = reviewCaptchaRequiredFromEnv(process.env.NEXT_PUBLIC_ENABLE_REVIEW_CAPTCHA);
  if (!enabled) {
    return { provider: "turnstile", siteKey: "", enabled: false, configured: false };
  }

  const provider = (process.env.NEXT_PUBLIC_CAPTCHA_PROVIDER ?? "turnstile").trim().toLowerCase();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  const configured = provider === "turnstile"
    && siteKey.length > 0
    && siteKey !== "YOUR_CLOUDFLARE_TURNSTILE_SITE_KEY";

  return {
    provider: "turnstile",
    siteKey: configured ? siteKey : "",
    enabled: true,
    configured,
  };
}
