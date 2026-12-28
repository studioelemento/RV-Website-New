import "server-only";
import { publicSiteEnabled } from "@shared/production-features";

export type CaptchaClientConfig = {
  provider: "turnstile";
  siteKey: string;
  configured: boolean;
};

export function reviewSubmissionEnabled() {
  return publicSiteEnabled() || process.env.NODE_ENV === "development"
    || (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_REVIEW_PREVIEW !== "false");
}

export function getCaptchaClientConfig(): CaptchaClientConfig {
  const provider = (process.env.NEXT_PUBLIC_CAPTCHA_PROVIDER ?? "turnstile").trim().toLowerCase();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? "";
  const configured = provider === "turnstile"
    && siteKey.length > 0
    && siteKey !== "YOUR_CLOUDFLARE_TURNSTILE_SITE_KEY";

  return {
    provider: "turnstile",
    siteKey: configured ? siteKey : "",
    configured,
  };
}
