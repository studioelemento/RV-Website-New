import type { Metadata } from "next";
import { Container } from "@/components/ui/layout";
import { TrackOrderView } from "@/components/tracking/track-order-view";
import "./track-order.css";

export const metadata: Metadata = {
  title: "Track Order | RV Brothers Business Consortium",
  description:
    "Secure guest order status and shipment tracking using Email OTP or secure tracking link — no account required.",
  robots: { index: false, follow: false },
};

export default function TrackOrderPage() {
  return (
    <>
      <section className="tracking-hero">
        <Container className="tracking-hero-inner">
          <p className="tracking-eyebrow">Order Support</p>
          <h1>Track your order<span>.</span></h1>
          <p className="tracking-intro">
            Access verified order status, dispatch updates, and courier tracking details securely through Email OTP, your checkout session, or a secure email tracking link.
          </p>
        </Container>
      </section>

      <section className="tracking-content">
        <Container>
          <TrackOrderView />
        </Container>
      </section>
    </>
  );
}
