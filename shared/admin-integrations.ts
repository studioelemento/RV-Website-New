export type IntegrationProviderKey =
  | "RAZORPAY"
  | "SMTP"
  | "CLOUDFLARE_TURNSTILE"
  | "GOOGLE_ANALYTICS";

export type IntegrationMode = "TEST" | "LIVE";

export type IntegrationAvailability = "OPERATIONAL" | "PLANNED" | "OPTIONAL";

export type IntegrationSourceType = "DATABASE" | "ENVIRONMENT" | "UNCONFIGURED" | "DECRYPTION_ERROR";

export const RAZORPAY_REQUIRED_WEBHOOK_EVENTS = [
  "payment.authorized",
  "payment.captured",
  "payment.failed",
  "order.paid",
  "refund.created",
  "refund.processed",
  "refund.failed",
] as const;

export type IntegrationCardDto = {
  provider: IntegrationProviderKey;
  name: string;
  category: string;
  purpose: string;
  availability: IntegrationAvailability;
  targetPhase: string;
  isEnabled: boolean;
  mode: IntegrationMode;
  configured: boolean;
  statusLabel: string;
  lastVerifiedAt: string | null;
  lastVerificationStatus: string | null;
  lastVerificationMessage: string | null;
  source: IntegrationSourceType;
};

export type RazorpayEnvironmentConfigDto = {
  mode: IntegrationMode;
  keyId: string | null;
  keyIdHint: string | null;
  keySecretConfigured: boolean;
  keySecretHint: string | null;
  keySecretRotatedAt: string | null;
  webhookSecretConfigured: boolean;
  webhookSecretHint: string | null;
  webhookSecretRotatedAt: string | null;
  webhookUrl: string;
  source: IntegrationSourceType;
  ready: boolean;
  missingFields: string[];
};

export type RazorpayIntegrationDetailDto = {
  provider: "RAZORPAY";
  isEnabled: boolean;
  mode: IntegrationMode;
  encryptionKeyConfigured: boolean;
  encryptionKeyVersion: number;
  lastVerifiedAt: string | null;
  lastVerificationStatus: string | null;
  lastVerificationMessage: string | null;
  lastWebhookVerifiedAt: string | null;
  webhookVerificationNote: string;
  requiredWebhookEvents: readonly string[];
  updatedByEmail: string | null;
  updatedAt: string;
  test: RazorpayEnvironmentConfigDto;
  live: RazorpayEnvironmentConfigDto;
};

export type IntegrationsOverviewDto = {
  cards: IntegrationCardDto[];
  razorpay: RazorpayIntegrationDetailDto;
  canManage: boolean;
  googleAnalytics?: {
    enabled: boolean;
    measurementId: string;
    configured: boolean;
    events: Record<string, boolean>;
    updatedAt: string | null;
  };
};

export function maskIdentifierHint(value: string | null | undefined): string | null {
  const clean = value?.trim();
  if (!clean) return null;
  if (clean.length <= 4) return "••••";
  return `••••${clean.slice(-4)}`;
}

export function validateRazorpayKeyIdFormat(keyId: string, mode: IntegrationMode): string | null {
  const clean = keyId.trim();
  if (!clean) return null;
  const expectedPrefix = mode === "TEST" ? "rzp_test_" : "rzp_live_";
  if (!clean.startsWith(expectedPrefix)) {
    return `${mode} Key ID must start with "${expectedPrefix}".`;
  }
  if (!/^rzp_(test|live)_[A-Za-z0-9]{6,40}$/.test(clean)) {
    return `Enter a valid Razorpay ${mode} Key ID.`;
  }
  return null;
}
