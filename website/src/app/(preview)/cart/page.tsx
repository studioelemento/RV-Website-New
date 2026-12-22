import type { Metadata } from "next";
import { requireSitePreview } from "@/lib/preview";
import { CartPageView } from "./cart-page-view";

export const metadata: Metadata = {
  title: "Shopping cart | RV Brothers Business Consortium",
  robots: { index: false, follow: false },
};

export default async function Page() {
  await requireSitePreview();
  return <CartPageView />;
}
