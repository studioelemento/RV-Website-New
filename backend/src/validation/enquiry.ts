import { enquiryCategories, enquiryLimits, isEnquirySourcePage } from "@shared/enquiries";
import type { EnquiryCategoryValue, EnquiryFieldErrors } from "@shared/enquiries";

export type ValidEnquiry = {
  submissionKey: string;
  fullName: string;
  organisation: string | null;
  email: string;
  mobile: string;
  category: EnquiryCategoryValue;
  subject: string;
  message: string;
  sourcePage: string | null;
};

type ValidationResult = { ok: true; data: ValidEnquiry } | { ok: false; fields?: EnquiryFieldErrors };

const submissionKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validateEnquiry(input: unknown): ValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false };
  const raw = input as Record<string, unknown>;
  const { submissionKey, sourcePage } = raw;
  if (
    typeof submissionKey !== "string" || !submissionKeyPattern.test(submissionKey) ||
    (sourcePage !== undefined && !isEnquirySourcePage(sourcePage)) ||
    (raw.website !== undefined && raw.website !== "")
  ) return { ok: false };

  const fields: EnquiryFieldErrors = {};
  const labels: Record<keyof typeof enquiryLimits, string> = {
    fullName: "your full name",
    organisation: "an organisation name",
    email: "your email address",
    mobile: "your mobile number",
    subject: "a subject",
    message: "your message",
  };
  function read(field: keyof typeof enquiryLimits, required = true) {
    const original = raw[field];
    const value = typeof original === "string" ? original.trim() : "";
    if (original !== undefined && typeof original !== "string") {
      fields[field] = `Enter ${labels[field]} as text.`;
    } else if (required && !value) {
      fields[field] = `Enter ${labels[field]}.`;
    } else if (value.length > enquiryLimits[field]) {
      fields[field] = `Use ${enquiryLimits[field]} characters or fewer.`;
    }
    return value;
  }

  const fullName = read("fullName");
  const organisation = read("organisation", false);
  const email = read("email").toLowerCase();
  const mobileInput = read("mobile");
  const digits = mobileInput.replace(/\D/g, "");
  const mobile = (mobileInput.startsWith("+") ? "+" : "") + digits;
  const subject = read("subject");
  const message = read("message");
  const category = enquiryCategories.find(({ value }) => value === raw.category)?.value;
  if (!fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = "Enter a valid email address.";
  if (!fields.mobile && (!/^\+?[\d ()-]+$/.test(mobileInput) || digits.length < 8 || digits.length > 15)) {
    fields.mobile = "Enter a valid mobile number with 8 to 15 digits.";
  }
  if (!category) fields.category = "Choose an enquiry type.";
  if (raw.privacyAcknowledged !== true) fields.privacyAcknowledged = "Acknowledge the privacy policy to continue.";
  if (!category || Object.keys(fields).length) return { ok: false, fields };

  return { ok: true, data: {
    submissionKey: submissionKey.toLowerCase(), fullName, organisation: organisation || null,
    email, mobile, category, subject, message, sourcePage: sourcePage ?? null,
  } };
}
