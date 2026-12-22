import type { Metadata } from "next";
import { Container } from "@/components/ui/layout";
import { TrackOrderView } from "@/components/tracking/track-order-view";

export const metadata: Metadata = {
  title: "Track Order | RV Brothers Business Consortium",
  description:
    "Secure guest order status and shipment tracking using Email OTP or secure tracking link — no account required.",
  robots: { index: false, follow: false },
};

export default function TrackOrderPage() {
  return (
    <>
      <section
        style={{
          background: "#F4F5F2",
          borderBottom: "1px solid #E2E6E8",
          padding: "3.5rem 0 2.75rem",
        }}
      >
        <Container>
          <p
            style={{
              margin: "0 0 0.5rem",
              fontSize: "0.78rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#294B60",
            }}
          >
            Order Support
          </p>
          <h1
            style={{
              margin: 0,
              fontFamily: "var(--font-heading), sans-serif",
              fontSize: "clamp(1.9rem, 3vw, 2.6rem)",
              fontWeight: 700,
              color: "#102B3F",
              letterSpacing: "-0.02em",
            }}
          >
            Track your order
          </h1>
          <p
            style={{
              margin: "0.75rem 0 0",
              maxWidth: "42rem",
              color: "#4B5563",
              lineHeight: 1.65,
            }}
          >
            Access verified order status, dispatch updates, and courier tracking details securely through Email OTP, your checkout session, or a secure email tracking link.
          </p>
        </Container>
      </section>

      <section style={{ padding: "3rem 0 4rem" }}>
        <Container>
          <TrackOrderView />
        </Container>
      </section>
    </>
  );
}
