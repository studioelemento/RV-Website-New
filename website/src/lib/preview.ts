import "server-only";
import { notFound } from "next/navigation";
import { connection } from "next/server";

export async function requireSitePreview() {
  await connection();
  if (process.env.NODE_ENV !== "development" && process.env.ENABLE_SITE_PREVIEW === "false") {
    notFound();
  }
}
