import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { persistEnquiry } from "@/db/enquiries";
import { resolvePrivacyPolicyVersion } from "@/services/policies/policies";
import type { ValidEnquiry } from "@/validation/enquiry";

const duplicateWindowMs = 10 * 60_000;

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function submitEnquiry(enquiry: ValidEnquiry) {
  const now = new Date();
  const { submissionKey, sourcePage, ...form } = enquiry;
  const payloadHash = hash(JSON.stringify({ ...form, sourcePage }));
  const duplicateKey = hash(JSON.stringify([form, Math.floor(now.getTime() / duplicateWindowMs)]));
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  const reference = `RVB-${day}-${randomBytes(8).toString("hex").toUpperCase()}`;
  const privacyPolicyVersion = await resolvePrivacyPolicyVersion(undefined, now);

  return persistEnquiry({
    ...form,
    submissionKey,
    sourcePage,
    payloadHash,
    duplicateKey,
    reference,
    privacyAcknowledgedAt: now,
    privacyPolicyVersion,
  });
}
