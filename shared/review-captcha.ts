/**
 * Review CAPTCHA (Cloudflare Turnstile) is opt-in.
 * Default: off. Set ENABLE_REVIEW_CAPTCHA=true (backend) and
 * NEXT_PUBLIC_ENABLE_REVIEW_CAPTCHA=true (website) to require it again.
 */
export function reviewCaptchaRequiredFromEnv(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true";
}
