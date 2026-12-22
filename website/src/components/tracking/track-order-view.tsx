"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Loader2, MailCheck, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import type { PublicOrderDetail } from "@shared/orders";

export function TrackOrderView() {
  const [step, setStep] = useState<"lookup" | "otp" | "link_confirm" | "viewed">("lookup");
  const [orderRef, setOrderRef] = useState("");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [order, setOrder] = useState<PublicOrderDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedAwb, setCopiedAwb] = useState(false);

  // Detect ?token= query param without consuming it on GET (scanner-safe!)
  useEffect(() => {
    const t = window.setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const tok = params.get("token");
      if (tok && tok.length >= 20) {
        setLinkToken(tok);
        setStep("link_confirm");
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  async function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await fetch("/api/tracking/otp-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderReference: orderRef.trim(), email: email.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: { message?: string }; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        setError(json.error?.message ?? "Unable to send verification code.");
        return;
      }
      setNotice(json.data?.message ?? "If the details match an eligible order, a verification code has been sent.");
      setStep("otp");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/tracking/otp-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderReference: orderRef.trim(), email: email.trim(), otpCode: otpCode.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: { order?: PublicOrderDetail }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.order) {
        setError(json.error?.message ?? "Verification failed.");
        return;
      }
      setOrder(json.data.order);
      setStep("viewed");
    } finally {
      setBusy(false);
    }
  }

  async function exchangeLink() {
    if (!linkToken) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/tracking/link-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: linkToken }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: { order?: PublicOrderDetail }; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data?.order) {
        setError(json.error?.message ?? "Tracking link is invalid or expired.");
        return;
      }
      // Strip token from browser URL immediately after exchanging for HttpOnly session cookie
      window.history.replaceState({}, "", "/track-order");
      setLinkToken(null);
      setOrder(json.data.order);
      setStep("viewed");
    } finally {
      setBusy(false);
    }
  }

  function copyAwb(awb: string) {
    navigator.clipboard?.writeText(awb).catch(() => {});
    setCopiedAwb(true);
    window.setTimeout(() => setCopiedAwb(false), 1800);
  }

  const latestShipment = order?.shipments?.[0] ?? null;

  return (
    <div style={{ maxWidth: "46rem", margin: "0 auto", background: "#FFFFFF", border: "1px solid #E2E6E8", borderRadius: "1rem", padding: "2rem" }}>
      {error && (
        <div role="alert" style={{ marginBottom: "1rem", borderRadius: "0.5rem", border: "1px solid #FECACA", background: "#FEF2F2", padding: "0.75rem 1rem", fontSize: "0.875rem", color: "#991B1B" }}>
          {error}
        </div>
      )}
      {notice && step === "otp" && (
        <div style={{ marginBottom: "1rem", borderRadius: "0.5rem", border: "1px solid #CBD5E1", background: "#F8FAFC", padding: "0.75rem 1rem", fontSize: "0.875rem", color: "#102B3F" }}>
          {notice}
        </div>
      )}

      {step === "link_confirm" && (
        <div style={{ display: "grid", gap: "1rem", textAlign: "center", padding: "1rem 0" }}>
          <ShieldCheck size={32} style={{ color: "#102B3F", margin: "0 auto" }} aria-hidden="true" />
          <h2 style={{ margin: 0, color: "#102B3F", fontSize: "1.25rem" }}>Secure tracking link ready</h2>
          <p style={{ margin: 0, color: "#4B5563", fontSize: "0.92rem" }}>
            Click below to open your protected guest order session. This step prevents automated email scanners from consuming your link.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void exchangeLink()}
            style={{ justifySelf: "center", background: "#102B3F", color: "#FFFFFF", border: "none", borderRadius: "0.6rem", padding: "0.75rem 1.5rem", fontWeight: 600, cursor: "pointer" }}
          >
            {busy ? "Verifying link…" : "Open Order Tracking"}
          </button>
        </div>
      )}

      {step === "lookup" && (
        <form onSubmit={(e) => void requestOtp(e)} style={{ display: "grid", gap: "1rem" }}>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
            <MailCheck size={22} style={{ color: "#102B3F", marginTop: "0.1rem", flexShrink: 0 }} aria-hidden="true" />
            <div>
              <h2 style={{ margin: 0, fontSize: "1.15rem", color: "#102B3F" }}>Verify with Email OTP</h2>
              <p style={{ margin: "0.25rem 0 0", color: "#697378", fontSize: "0.875rem" }}>
                Enter your order reference and checkout email. No account or password required.
              </p>
            </div>
          </div>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.875rem", fontWeight: 500, color: "#171B1E" }}>
            Order reference
            <input required value={orderRef} onChange={(e) => setOrderRef(e.target.value)} placeholder="RVB-ORD-YYYYMMDD-XXXXXX" style={{ border: "1px solid #CBD5E1", borderRadius: "0.5rem", padding: "0.65rem 0.8rem", fontSize: "0.95rem" }} />
          </label>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.875rem", fontWeight: 500, color: "#171B1E" }}>
            Checkout email address
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" style={{ border: "1px solid #CBD5E1", borderRadius: "0.5rem", padding: "0.65rem 0.8rem", fontSize: "0.95rem" }} />
          </label>
          <button
            type="submit"
            disabled={busy}
            style={{ background: "#102B3F", color: "#FFFFFF", border: "none", borderRadius: "0.6rem", padding: "0.75rem 1.25rem", fontWeight: 600, fontSize: "0.95rem", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}
          >
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            Send Verification Code
          </button>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={(e) => void verifyOtp(e)} style={{ display: "grid", gap: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.15rem", color: "#102B3F" }}>Enter 6-digit verification code</h2>
          <label style={{ display: "grid", gap: "0.35rem", fontSize: "0.875rem", fontWeight: 500 }}>
            Verification code (valid 10 minutes)
            <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" style={{ border: "1px solid #CBD5E1", borderRadius: "0.5rem", padding: "0.75rem", fontSize: "1.2rem", letterSpacing: "0.2em", textAlign: "center" }} />
          </label>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
            <button type="submit" disabled={busy} style={{ background: "#102B3F", color: "#FFFFFF", border: "none", borderRadius: "0.6rem", padding: "0.7rem 1.4rem", fontWeight: 600, cursor: "pointer" }}>
              {busy ? "Verifying…" : "Verify & View Order"}
            </button>
            <button type="button" onClick={() => setStep("lookup")} style={{ background: "transparent", color: "#294B60", border: "1px solid #CBD5E1", borderRadius: "0.6rem", padding: "0.7rem 1.2rem", cursor: "pointer" }}>
              Back
            </button>
          </div>
        </form>
      )}

      {step === "viewed" && order && (
        <div style={{ display: "grid", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem", borderBottom: "1px solid #E2E6E8", paddingBottom: "1rem" }}>
            <div>
              <p style={{ margin: 0, fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#294B60", fontWeight: 700 }}>Verified Guest Order</p>
              <h2 style={{ margin: "0.2rem 0 0", color: "#102B3F", fontSize: "1.4rem" }}>{order.orderReference}</h2>
              <p style={{ margin: "0.2rem 0 0", color: "#697378", fontSize: "0.875rem" }}>
                Status: <strong>{order.orderStatus}</strong> · Payment: <strong>{order.paymentStatus}</strong>
              </p>
            </div>
            <Link href={`/checkout/orders/${encodeURIComponent(order.orderReference)}`} style={{ alignSelf: "center", color: "#102B3F", fontWeight: 600, fontSize: "0.875rem" }}>
              Open full order summary →
            </Link>
          </div>

          {latestShipment ? (
            <div style={{ borderRadius: "0.75rem", border: "1px solid #E2E6E8", background: "#F8FAFC", padding: "1rem", display: "grid", gap: "0.5rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 600, color: "#102B3F" }}>
                <Truck size={18} aria-hidden="true" />
                {latestShipment.courierName} (Manually updated status)
              </div>
              {latestShipment.trackingNumber && (
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.875rem" }}>
                  <span>AWB: <strong style={{ fontFamily: "monospace" }}>{latestShipment.trackingNumber}</strong></span>
                  <button type="button" onClick={() => copyAwb(latestShipment.trackingNumber!)} style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", background: "transparent", border: "1px solid #CBD5E1", borderRadius: "0.35rem", padding: "0.15rem 0.5rem", fontSize: "0.75rem", cursor: "pointer" }}>
                    {copiedAwb ? <Check size={12} /> : <Copy size={12} />} {copiedAwb ? "Copied" : "Copy"}
                  </button>
                </div>
              )}
              {latestShipment.estimatedDeliveryDate && (
                <p style={{ margin: 0, fontSize: "0.82rem", color: "#4B5563" }}>
                  Estimated delivery (3–7 business days after dispatch): {new Date(latestShipment.estimatedDeliveryDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                </p>
              )}
              {latestShipment.trackingUrl && /^https:\/\//i.test(latestShipment.trackingUrl) && (
                <a href={latestShipment.trackingUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", justifySelf: "start", marginTop: "0.25rem", background: "#102B3F", color: "#FFFFFF", textDecoration: "none", padding: "0.55rem 1rem", borderRadius: "0.5rem", fontSize: "0.85rem", fontWeight: 600 }}>
                  Track Shipment with Courier <ExternalLink size={14} aria-hidden="true" />
                </a>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", gap: "0.65rem", alignItems: "center", color: "#4B5563", fontSize: "0.9rem" }}>
              <PackageCheck size={18} style={{ color: "#294B60" }} aria-hidden="true" />
              Shipment details will appear here once packed and dispatched (typically within 1–2 business days).
            </div>
          )}

          <div>
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "0.95rem", color: "#102B3F" }}>Items ({order.items.length})</h3>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: "0.5rem" }}>
              {order.items.map((item) => (
                <li key={item.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.875rem", padding: "0.5rem 0", borderBottom: "1px solid #F1F5F9" }}>
                  <span>{item.productName} × {item.quantity}</span>
                  <strong>₹{item.lineDiscountedGross}</strong>
                </li>
              ))}
            </ul>
            <p style={{ margin: "0.75rem 0 0", textAlign: "right", fontSize: "1rem", color: "#102B3F" }}>
              Total: <strong>₹{order.pricing.finalPayableAmount}</strong>
            </p>
          </div>

          <div style={{ fontSize: "0.82rem", color: "#697378", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
            <span>Need help? <Link href="/contact" style={{ color: "#102B3F", fontWeight: 600 }}>Contact Support</Link></span>
            <span><Link href="/return-refund-policy" style={{ color: "#294B60" }}>Return &amp; Refund Policy</Link></span>
          </div>
        </div>
      )}
    </div>
  );
}
