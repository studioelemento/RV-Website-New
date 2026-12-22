import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <section
      style={{
        minHeight: "60vh",
        display: "grid",
        placeItems: "center",
        padding: "4rem 1.5rem",
        textAlign: "center",
        background: "#F4F5F2",
      }}
    >
      <div style={{ maxWidth: "32rem" }}>
        <p style={{ margin: "0 0 0.5rem", fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#294B60" }}>
          404 — Page Not Found
        </p>
        <h1 style={{ margin: "0 0 0.75rem", fontSize: "clamp(1.75rem, 3vw, 2.35rem)", color: "#102B3F" }}>
          We couldn’t find that page.
        </h1>
        <p style={{ margin: "0 0 1.5rem", color: "#697378", lineHeight: 1.6 }}>
          The page may have moved or is no longer available. Return to the homepage to explore our businesses and products.
        </p>
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
            padding: "0.7rem 1.25rem",
            borderRadius: "0.45rem",
            background: "#102B3F",
            color: "#FFFFFF",
            fontWeight: 600,
            fontSize: "0.9rem",
            textDecoration: "none",
          }}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Return Home
        </Link>
      </div>
    </section>
  );
}
