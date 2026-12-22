import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderPreparationView } from "@/components/checkout/order-preparation-view";
import { orderFunctionalityEnabled } from "@/lib/cart-preview";
import { getInitialGuestOrder } from "@/lib/order-relay";

export const metadata: Metadata = {
  title: "Prepared Order Status | RV Brothers Business Consortium",
  description: "Unpaid test order preparation and commercial summary.",
  robots: { index: false, follow: false },
};

type OrderPageProps = {
  params: Promise<{ orderReference: string }>;
};

export default async function OrderPreparationPage({ params }: OrderPageProps) {
  if (!orderFunctionalityEnabled()) {
    notFound();
  }

  const { orderReference } = await params;
  const initialOutcome = await getInitialGuestOrder(orderReference);

  return (
    <OrderPreparationView
      orderReference={orderReference}
      initialOutcome={initialOutcome}
    />
  );
}
