import "server-only";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { publicSiteEnabled } from "@shared/production-features";

export function siteAccessEnabled(): boolean {
  return publicSiteEnabled() || process.env.NODE_ENV === "development" || process.env.ENABLE_SITE_PREVIEW !== "false";
}

export async function requireSitePreview() {
  await connection();
  if (!siteAccessEnabled()) {
    notFound();
  }
}
