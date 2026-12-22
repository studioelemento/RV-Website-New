import { decodeArticleHtmlEntities } from "./article-rich-text";

export type PolicyType =
  | "PRIVACY_POLICY"
  | "TERMS_AND_CONDITIONS"
  | "SHIPPING_POLICY"
  | "RETURN_REFUND_POLICY";

export type PolicyVersionStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type MarketingConsentSource = "CHECKOUT" | "ENQUIRY" | "MANUAL";

export const policySlugByType: Record<PolicyType, string> = {
  PRIVACY_POLICY: "privacy-policy",
  TERMS_AND_CONDITIONS: "terms-and-conditions",
  SHIPPING_POLICY: "shipping-policy",
  RETURN_REFUND_POLICY: "return-refund-policy",
};

export const policyTypeBySlug: Record<string, PolicyType> = {
  "privacy-policy": "PRIVACY_POLICY",
  "terms-and-conditions": "TERMS_AND_CONDITIONS",
  "shipping-policy": "SHIPPING_POLICY",
  "return-refund-policy": "RETURN_REFUND_POLICY",
};

export const marketingConsentWordingVersion = "mc-v1.0";
export const marketingConsentWordingText =
  "I would like to receive optional updates about new products and consortium announcements from RV Brothers. (Optional — not required to place an order)";

export type PolicyTocItem = {
  id: string;
  text: string;
  level: 2 | 3;
};

export type PublicPolicyDocument = {
  policyType: PolicyType;
  slug: string;
  title: string;
  summary: string;
  versionNumber: number;
  versionCode: string;
  status: PolicyVersionStatus;
  isCompleteLegalText: boolean;
  isPreviewDraft: boolean;
  effectiveAt: string | null;
  publishedAt: string | null;
  contentHtml: string;
  headings: PolicyTocItem[];
  seoTitle: string;
  seoDescription: string;
};

export type CheckoutPolicyVersions = {
  termsVersion: string;
  privacyPolicyVersion: string;
  shippingPolicyVersion: string;
  returnRefundPolicyVersion: string;
};

export type CheckoutMarketingConsentState = {
  optIn: boolean;
  wordingVersion: string;
  wordingText: string;
  consentedAt: string | null;
};

export function extractPolicyHeadings(contentHtml: string): PolicyTocItem[] {
  const items: PolicyTocItem[] = [];
  const used = new Map<string, number>();
  const headingPattern = /<h([23])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = headingPattern.exec(contentHtml)) !== null) {
    const level = Number(match[1]) as 2 | 3;
    const rawText = decodeArticleHtmlEntities(match[2].replace(/<[^>]+>/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    if (!rawText) continue;
    const base = rawText
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section";
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count + 1}`;
    items.push({ id, text: rawText, level });
  }
  return items;
}
