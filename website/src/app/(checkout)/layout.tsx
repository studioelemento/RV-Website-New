import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { checkoutFunctionalityEnabled } from "@/lib/cart-preview";
import { requireSitePreview } from "@/lib/preview";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function CheckoutGroupLayout({ children }: { children: ReactNode }) {
  await requireSitePreview();
  if (!checkoutFunctionalityEnabled()) {
    notFound();
  }

  return <>{children}</>;
}
