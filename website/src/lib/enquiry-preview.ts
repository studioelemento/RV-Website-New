import "server-only";
import { publicSiteEnabled } from "@shared/production-features";

export function enquiryPreviewEnabled() {
  return publicSiteEnabled() || process.env.NODE_ENV === "development" ||
    (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_ENQUIRY_PREVIEW !== "false");
}
