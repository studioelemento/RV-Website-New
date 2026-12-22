import type { Metadata } from "next";
import type { CheckoutSourceMode } from "@shared/checkout";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { getInitialCheckout } from "@/lib/checkout-relay";
import { getPaymentTrustConfig } from "@/lib/payment-trust";

export const metadata: Metadata = {
  title: "Checkout | RV Brothers Business Consortium",
  description: "Complete your RV Brothers guest purchase details.",
  robots: { index: false, follow: false },
};

type CheckoutPageProps = {
  searchParams: Promise<{ source?: string | string[] }>;
};

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const params = await searchParams;
  const rawSource = Array.isArray(params.source) ? params.source[0] : params.source;
  const source: CheckoutSourceMode = rawSource === "buy-now" ? "buy-now" : "cart";

  const initial = await getInitialCheckout(source);
  const paymentTrust = getPaymentTrustConfig();

  return (
    <CheckoutView
      source={source}
      initialCheckout={initial.checkout}
      initialFailed={initial.failed}
      paymentTrust={paymentTrust}
    />
  );
}
