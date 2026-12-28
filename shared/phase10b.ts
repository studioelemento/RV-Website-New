export type ShippingSlabAdminDto = {
  id: string;
  label: string | null;
  minWeightGrams: number;
  maxWeightGrams: number;
  chargeInr: string;
  isActive: boolean;
  isPreviewFixture: boolean;
  version: number;
  archivedAt: string | null;
  orderCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ShippingSettingsOverviewDto = {
  slabs: ShippingSlabAdminDto[];
  overlaps: { firstSlabId: string; secondSlabId: string; overlapStartGrams: number; overlapEndGrams: number }[];
  gaps: { gapStartGrams: number; gapEndGrams: number }[];
  missingWeightSkus: { variantId: string; sku: string; productName: string; productSlug: string }[];
  couriers: CourierPartnerDto[];
  canManage: boolean;
};

export type CourierPartnerDto = {
  id: string;
  name: string;
  trackingUrlTemplate: string | null;
  websiteUrl: string | null;
  supportPhone: string | null;
  isActive: boolean;
  displayOrder: number;
};

export type ShippingPreviewResultDto = {
  weightGrams: number;
  matched: boolean;
  slab: ShippingSlabAdminDto | null;
  chargeInr: string | null;
  message: string;
};

export type SmtpTlsMode = "TLS" | "STARTTLS" | "NONE";

export type SmtpIntegrationDetailDto = {
  isEnabled: boolean;
  host: string | null;
  port: number;
  tlsMode: SmtpTlsMode;
  username: string | null;
  passwordConfigured: boolean;
  passwordHint: string | null;
  fromName: string | null;
  fromEmail: string | null;
  replyToEmail: string | null;
  source: "DATABASE" | "ENVIRONMENT" | "DECRYPTION_ERROR" | "UNCONFIGURED";
  ready: boolean;
  missingFields: string[];
  lastVerifiedAt: string | null;
  lastVerificationStatus: string | null;
  lastVerificationMessage: string | null;
};

export type TurnstileIntegrationDetailDto = {
  isEnabled: boolean;
  siteKey: string | null;
  secretConfigured: boolean;
  secretHint: string | null;
  enabledForms: string[];
  mode: "TEST" | "LIVE";
  source: "DATABASE" | "ENVIRONMENT" | "DECRYPTION_ERROR" | "UNCONFIGURED";
  ready: boolean;
  lastVerifiedAt: string | null;
  lastVerificationStatus: string | null;
  lastVerificationMessage: string | null;
};

export const EMAIL_TEMPLATE_KEYS = [
  // 12 Customer notifications
  "ORDER_CONFIRMED",
  "PAYMENT_STATUS_UPDATE",
  "ORDER_SHIPPED",
  "ORDER_DELIVERED",
  "CANCELLATION_ACKNOWLEDGED",
  "CANCELLATION_DECIDED",
  "RETURN_ACKNOWLEDGED",
  "REPLACEMENT_SHIPPED",
  "REFUND_INITIATED",
  "REFUND_COMPLETED",
  "ORDER_TRACKING_OTP",
  "ENQUIRY_ACKNOWLEDGED",
    "ENQUIRY_REPLY",
  // 6 Admin communications
  "ADMIN_ACCOUNT_ACTIVATION",
  "ADMIN_PASSWORD_RESET",
  "ADMIN_NEW_ORDER",
  "ADMIN_NEW_ENQUIRY",
  "ADMIN_NEW_PENDING_REVIEW",
  "ADMIN_PAYMENT_EXCEPTION",
] as const;

export type EmailTemplateKey = (typeof EMAIL_TEMPLATE_KEYS)[number];

export type EmailTemplateDto = {
  id: string;
  key: EmailTemplateKey;
  category: "CUSTOMER" | "ADMIN";
  name: string;
  subject: string;
  bodyHtml: string;
  isEssential: boolean;
  isEnabled: boolean;
  version: number;
  allowedPlaceholders: string[];
  updatedByEmail: string | null;
  updatedAt: string;
};

export type NotificationLogDto = {
  id: string;
  eventKey: string;
  eventType: string;
  templateKey: string | null;
  referenceCode: string | null;
  maskedRecipient: string | null;
  status: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  sentAt: string | null;
  providerMessageId: string | null;
  lastError: string | null;
  isSensitive: boolean;
  createdAt: string;
};

export type ScheduledJobStatusDto = {
  jobName: string;
  label: string;
  recommendedSchedule: string;
  description: string;
  currentlyLocked: boolean;
  lockedUntil: string | null;
  lastRun: {
    id: string;
    status: string;
    startedAt: string;
    finishedAt: string | null;
    durationMs: number | null;
    summaryJson: Record<string, unknown> | null;
    errorMessage: string | null;
  } | null;
};

export const TRACKING_URL_SAFE_PROTOCOLS = new Set(["https:"]);

export function isValidSafeHttpsUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return TRACKING_URL_SAFE_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

export function maskEmailAddress(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 0) return "•••";
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${local.slice(0, 1)}***@${domain}`;
}
