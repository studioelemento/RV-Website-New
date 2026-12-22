export const enquiryCategories = [
  { value: "GENERAL", label: "General Enquiry" },
  { value: "INDUSTRIAL_FASTENERS_BEARINGS", label: "Industrial Fasteners & Bearings" },
  { value: "EDUCATIONAL_TOYS", label: "Educational Toys" },
  { value: "FMCG_HEALTH_ESSENTIALS", label: "FMCG & Health Essentials" },
  { value: "DISTRIBUTION_PARTNERSHIPS", label: "Distribution & Partnerships" },
  { value: "PRODUCT_ORDER_SUPPORT", label: "Product & Order Support" },
] as const;

export const businessEnquiryContexts = [
  { slug: "industrial-fasteners-bearings", category: "INDUSTRIAL_FASTENERS_BEARINGS" },
  { slug: "educational-toys", category: "EDUCATIONAL_TOYS" },
  { slug: "fmcg-health-essentials", category: "FMCG_HEALTH_ESSENTIALS" },
] as const;

export type EnquiryCategoryValue = typeof enquiryCategories[number]["value"];

export const enquiryLimits = {
  fullName: 120,
  organisation: 160,
  email: 254,
  mobile: 24,
  subject: 160,
  message: 3000,
} as const;

export type EnquiryField = keyof typeof enquiryLimits | "category" | "privacyAcknowledged";
export type EnquiryFieldErrors = Partial<Record<EnquiryField, string>>;

export const maxEnquiryBodyBytes = 16 * 1024;

export function isEnquirySourcePage(value: unknown): value is string {
  return value === "/contact"
    || businessEnquiryContexts.some(({ slug }) => value === `/businesses/${slug}`)
    || (typeof value === "string" && value.length <= 166 && /^\/shop\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value));
}
