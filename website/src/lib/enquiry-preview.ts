import "server-only";

export function enquiryPreviewEnabled() {
  return process.env.NODE_ENV === "development" ||
    (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_ENQUIRY_PREVIEW !== "false");
}
