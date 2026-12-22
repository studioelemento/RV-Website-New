"use client";

import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Headset,
  Loader2,
  MapPin,
  Package,
  Receipt,
  RotateCw,
  Scale,
  ShieldAlert,
  User,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { trackGaEvent, trackVerifiedPurchaseOnce } from "@/lib/analytics";
import {
  cancellationLimits,
  type PublicOrderAddressSnapshot,
  type PublicOrderDetail,
} from "@shared/orders";
import { Container } from "@/components/ui/layout";
import { formatRupees } from "@/lib/catalogue-product";
import {
  fetchOrderDetailRequest,
  postCreateRazorpayOrder,
  postOrderCancellationRequest,
  postRecordRazorpayFailure,
  postVerifyRazorpayPayment,
} from "@/lib/order-client";
import {
  openRazorpayStandardCheckout,
  type RazorpaySuccessPayload,
} from "@/lib/razorpay-checkout";
import "./checkout.css";

type OrderPreparationViewProps = {
  orderReference: string;
  initialOutcome:
    | { kind: "ok"; order: PublicOrderDetail }
    | { kind: "access_denied"; message: string }
    | { kind: "not_found"; message: string }
    | { kind: "unavailable"; message: string };
};

function money(value: string | null | undefined): string {
  return formatRupees(value) ?? "—";
}

function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }) + " IST";
}

function formatRemaining(targetIso: string, nowMs: number): string {
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (diffMs <= 0) return "Expired";
  const totalSec = Math.floor(diffMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s remaining`;
}

function AddressBlock({
  title,
  addr,
}: {
  title: string;
  addr: PublicOrderAddressSnapshot;
}) {
  return (
    <div className="co-order-addr">
      <h3 className="co-order-subtitle">{title}</h3>
      <p className="co-order-addr-lines">
        <strong>{addr.recipientName}</strong>
        <br />
        {addr.addressLine1}
        {addr.locality ? `, ${addr.locality}` : ""}
        {addr.landmark ? ` (Landmark: ${addr.landmark})` : ""}
        <br />
        {addr.city}, {addr.stateName} ({addr.stateCode}) — {addr.postalCode}
        <br />
        India
      </p>
    </div>
  );
}

export function OrderPreparationView({
  orderReference,
  initialOutcome,
}: OrderPreparationViewProps) {
  const [outcome, setOutcome] = useState(initialOutcome);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelSuccessMsg, setCancelSuccessMsg] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  // Phase 10A Razorpay Standard Checkout state
  type PaymentUiPhase =
    | "idle"
    | "creating"
    | "checkout_open"
    | "verifying"
    | "pending_verification"
    | "failed"
    | "dismissed"
    | "succeeded";

  const [paymentPhase, setPaymentPhase] = useState<PaymentUiPhase>("idle");
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [pendingVerification, setPendingVerification] = useState<RazorpaySuccessPayload | null>(null);
  const paymentLockRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const pendingStorageKey = `rvb_rzp_pending_${orderReference}`;
  const order = outcome.kind === "ok" ? outcome.order : null;

  useEffect(() => {
    if (!order || order.paymentStatus !== "PAID") return;
    trackVerifiedPurchaseOnce({
      transactionId: order.orderReference,
      value: Number(order.pricing.finalPayableAmount) || 0,
      currency: "INR",
    });
  }, [order]);

  const isPaidFamily = Boolean(
    order &&
      (order.paymentStatus === "PAID" ||
        order.paymentStatus === "PARTIALLY_REFUNDED" ||
        order.paymentStatus === "REFUNDED"),
  );
  const isReservationExpired = Boolean(
    order &&
      nowMs !== null &&
      order.orderStatus === "PENDING_PAYMENT" &&
      new Date(order.reservationExpiresAt).getTime() <= nowMs,
  );

  // Recover any interrupted verification payload on mount/refresh
  useEffect(() => {
    if (!order || isPaidFamily) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = window.sessionStorage.getItem(pendingStorageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as RazorpaySuccessPayload;
        if (parsed?.razorpay_order_id && parsed?.razorpay_payment_id && parsed?.razorpay_signature) {
          setPendingVerification(parsed);
          setPaymentPhase("pending_verification");
          setPaymentMessage(
            "Your payment callback was received earlier and is awaiting server verification. Check status below to confirm.",
          );
        }
      } catch {
        // ignore corrupted storage
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [order, isPaidFamily, pendingStorageKey]);

  const clearPendingVerification = useCallback(() => {
    try {
      window.sessionStorage.removeItem(pendingStorageKey);
    } catch {
      // ignore
    }
    setPendingVerification(null);
  }, [pendingStorageKey]);

  const runVerifyPayload = useCallback(
    async (payload: RazorpaySuccessPayload) => {
      setPaymentPhase("verifying");
      setPaymentMessage("Verifying payment signature and capture status with Razorpay…");
      try {
        window.sessionStorage.setItem(pendingStorageKey, JSON.stringify(payload));
      } catch {
        // ignore storage restrictions
      }
      setPendingVerification(payload);

      const verifyRes = await postVerifyRazorpayPayment(orderReference, payload);
      if (verifyRes.ok) {
        const refreshed = await fetchOrderDetailRequest(orderReference);
        if (refreshed.ok) {
          setOutcome({ kind: "ok", order: refreshed.data.order });
        }
        if (verifyRes.data.outcome === "late_payment_expired_reservation") {
          clearPendingVerification();
          setPaymentPhase("failed");
          setPaymentMessage(
            "Payment was received after the reservation window expired. Our team will review and issue a refund or confirmation manually.",
          );
          return;
        }
        clearPendingVerification();
        setPaymentPhase("succeeded");
        setPaymentMessage("Payment verified and order confirmed.");
        idempotencyKeyRef.current = null;
        return;
      }

      if (verifyRes.code === "PAYMENT_NOT_CAPTURED" || verifyRes.code === "NETWORK_ERROR" || verifyRes.code === "PROVIDER_NETWORK_ERROR") {
        setPaymentPhase("pending_verification");
        setPaymentMessage(
          verifyRes.message || "Payment capture confirmation is still pending. Please check status again in a moment.",
        );
        return;
      }

      // Signature / amount / currency mismatch or merchant mismatch
      clearPendingVerification();
      setPaymentPhase("failed");
      setPaymentMessage(verifyRes.message || "Payment verification failed. Please retry or contact support.");
    },
    [orderReference, pendingStorageKey, clearPendingVerification],
  );

  async function handleProceedToPayment() {
    if (!order || paymentLockRef.current || isPaidFamily || isReservationExpired) return;
    paymentLockRef.current = true;
    setPaymentPhase("creating");
    setPaymentMessage("Preparing secure Razorpay payment order…");

    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }
      trackGaEvent("shippingPayment", "add_payment_info", {
        currency: "INR",
        payment_type: "Razorpay",
        value: Number(order.pricing.finalPayableAmount) || 0,
      });
      const initRes = await postCreateRazorpayOrder(order.orderReference, idempotencyKeyRef.current);
      if (!initRes.ok) {
        setPaymentPhase("failed");
        setPaymentMessage(initRes.message || "Unable to initiate payment right now.");
        paymentLockRef.current = false;
        return;
      }

      const checkout = initRes.data;
      setPaymentPhase("checkout_open");
      setPaymentMessage("Complete your payment in the Razorpay Checkout window…");

      await openRazorpayStandardCheckout({
        checkout,
        onSuccess: (response) => {
          void runVerifyPayload(response).finally(() => {
            paymentLockRef.current = false;
          });
        },
        onFailure: (reason) => {
          void postRecordRazorpayFailure(order.orderReference, {
            razorpay_order_id: checkout.razorpayOrderId,
            reason,
          });
          idempotencyKeyRef.current = null;
          setPaymentPhase("failed");
          setPaymentMessage(reason || "Payment failed. You can safely retry while your reservation is active.");
          paymentLockRef.current = false;
        },
        onDismiss: () => {
          void postRecordRazorpayFailure(order.orderReference, {
            razorpay_order_id: checkout.razorpayOrderId,
            reason: "Checkout closed before completing payment.",
          });
          idempotencyKeyRef.current = null;
          setPaymentPhase("dismissed");
          setPaymentMessage("Payment window closed before completion. You can resume payment while your reservation is active.");
          paymentLockRef.current = false;
        },
      });
    } catch (err) {
      setPaymentPhase("failed");
      setPaymentMessage(err instanceof Error ? err.message : "Unable to open Razorpay Checkout.");
      paymentLockRef.current = false;
    }
  }

  useEffect(() => {
    if (!order || order.orderStatus !== "PENDING_PAYMENT") return;
    const initial = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(id);
    };
  }, [order]);

  async function handleRetry() {
    setRetrying(true);
    const res = await fetchOrderDetailRequest(orderReference);
    setRetrying(false);
    if (res.ok) {
      setOutcome({ kind: "ok", order: res.data.order });
    } else if (res.status === 403) {
      setOutcome({ kind: "access_denied", message: res.message });
    } else if (res.status === 404) {
      setOutcome({ kind: "not_found", message: res.message });
    } else {
      setOutcome({ kind: "unavailable", message: res.message });
    }
  }

  async function handleCancellationSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!order || cancelSubmitting) return;

    const trimmed = reason.trim();
    if (trimmed.length < cancellationLimits.reasonMin) {
      setCancelError(`Please provide at least ${cancellationLimits.reasonMin} characters explaining the cancellation reason.`);
      return;
    }

    setCancelError(null);
    setCancelSuccessMsg(null);
    setCancelSubmitting(true);
    const res = await postOrderCancellationRequest(order.orderReference, trimmed);
    setCancelSubmitting(false);

    if (res.ok) {
      setOutcome({ kind: "ok", order: res.data.order });
      setReason("");
      setCancelSuccessMsg(
        "Your cancellation request has been recorded with status PENDING_REVIEW. Administrative review is required before cancellation takes effect.",
      );
      return;
    }

    setCancelError(res.message);
  }

  return (
    <div className="co-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>

      <header className="co-header">
        <Container className="co-header-row">
          <Link href="/" aria-label="RV Brothers Business Consortium home" className="co-logo-link">
            <Image
              src="/brand/rv-brothers-logo.png"
              alt=""
              width={961}
              height={215}
              sizes="(min-width: 70rem) 208px, 152px"
              priority
              className="co-logo-img"
            />
          </Link>
          <Link href="/#products" className="co-back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Continue exploring products</span>
          </Link>
        </Container>
      </header>

      <main id="main-content" className="co-main" tabIndex={-1}>
        <Container>
          <nav aria-label="Order preparation progress" className="co-progress">
            <ol role="list">
              <li>
                <Link href="/cart">Cart</Link>
              </li>
              <li>
                <ChevronRight size={13} aria-hidden="true" />
                <Link href="/checkout">Checkout</Link>
              </li>
              <li>
                <ChevronRight size={13} aria-hidden="true" />
                <span aria-current="step">{isPaidFamily ? "Order confirmed" : "Payment & confirmation"}</span>
              </li>
            </ol>
          </nav>

          {outcome.kind !== "ok" && (
            <section className="co-state-panel" role="alert" aria-labelledby="co-order-state-title">
              <span className="co-state-icon" aria-hidden="true">
                {outcome.kind === "access_denied" ? (
                  <ShieldAlert size={24} strokeWidth={1.6} />
                ) : (
                  <AlertCircle size={24} strokeWidth={1.6} />
                )}
              </span>
              <h1 className="co-state-title" id="co-order-state-title">
                {outcome.kind === "access_denied" && "Order session protection"}
                {outcome.kind === "not_found" && "Order reference not found"}
                {outcome.kind === "unavailable" && "Unable to load order details"}
              </h1>
              <p className="co-state-copy">{outcome.message}</p>
              <div className="co-state-actions">
                {outcome.kind === "unavailable" && (
                  <button
                    type="button"
                    className="co-primary-btn co-primary-btn--inline"
                    onClick={() => void handleRetry()}
                    disabled={retrying}
                  >
                    <RotateCw size={15} aria-hidden="true" />
                    {retrying ? "Retrying…" : "Try again"}
                  </button>
                )}
                <Link href="/cart" className="co-secondary-btn">
                  View shopping cart
                </Link>
                <Link href="/#products" className="co-secondary-btn">
                  Explore products
                </Link>
              </div>
            </section>
          )}

          {order && (
            <>
              <header className="co-intro">
                <p className="co-eyebrow">
                  {isPaidFamily
                    ? "Order confirmed"
                    : order.orderStatus === "EXPIRED" || isReservationExpired
                      ? "Reservation expired"
                      : "Order awaiting payment"}
                </p>
                <h1 className="co-title">Order {order.orderReference}</h1>
                <div className="co-subtitle-row">
                  <p className="co-subtitle">
                    Created {formatDateTime(order.createdAt)} · Status:{" "}
                    <strong>{order.orderStatus}</strong> · Payment: <strong>{order.paymentStatus}</strong>
                  </p>
                  {order.isPreviewFixtureOrder && (
                    <span className="co-source-pill">
                      Preview fixture order · Development testing only
                    </span>
                  )}
                </div>
              </header>

              <div className="co-grid">
                <div className="co-form-col">
                  {/* Reservation & Payment State Notice */}
                  <section className="co-order-alert" aria-labelledby="co-order-status-heading">
                    {isPaidFamily ? (
                      <>
                        <div className="co-order-alert-head">
                          <CheckCircle2 size={18} aria-hidden="true" style={{ color: "#16835F" }} />
                          <h2 className="co-section-title" id="co-order-status-heading">
                            Payment verified &amp; order confirmed
                          </h2>
                        </div>
                        <p className="co-order-alert-copy">
                          Your online payment has been verified ({order.paymentStatus}).
                          {order.paidAt ? ` Paid on ${formatDateTime(order.paidAt)}.` : ""}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="co-order-alert-head">
                          <Clock size={18} aria-hidden="true" />
                          <h2 className="co-section-title" id="co-order-status-heading">
                            {paymentPhase === "pending_verification"
                              ? "Payment verification pending"
                              : order.orderStatus === "EXPIRED" || isReservationExpired
                                ? "Reservation expired"
                                : "Payment pending & inventory reservation"}
                          </h2>
                        </div>
                        <p className="co-order-alert-copy">
                          {paymentMessage
                            ? paymentMessage
                            : order.paymentLiveEnabled
                              ? "Complete your payment securely via Razorpay before your inventory reservation expires."
                              : (order.paymentReadinessReason ||
                                "This record is an unpaid order prepared for payment integration. It is not a confirmed order, and no charge has been initiated.")}
                        </p>

                        {order.orderStatus === "PENDING_PAYMENT" && !isReservationExpired && (
                          <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                            {paymentPhase === "pending_verification" && pendingVerification ? (
                              <button
                                type="button"
                                className="co-primary-btn co-primary-btn--inline"
                                onClick={() => void runVerifyPayload(pendingVerification)}
                                disabled={false}
                              >
                                <RotateCw size={15} aria-hidden="true" />
                                Check Payment Status
                              </button>
                            ) : order.paymentLiveEnabled ? (
                              <button
                                type="button"
                                className="co-primary-btn co-primary-btn--inline"
                                onClick={() => void handleProceedToPayment()}
                                disabled={
                                  paymentPhase === "creating" ||
                                  paymentPhase === "checkout_open" ||
                                  paymentPhase === "verifying"
                                }
                              >
                                {paymentPhase === "creating" ||
                                paymentPhase === "checkout_open" ||
                                paymentPhase === "verifying" ? (
                                  <>
                                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                                    {paymentPhase === "verifying"
                                      ? "Verifying Payment…"
                                      : paymentPhase === "checkout_open"
                                        ? "Awaiting Checkout…"
                                        : "Starting Payment…"}
                                  </>
                                ) : (
                                  <>
                                    <CreditCard size={15} aria-hidden="true" />
                                    {paymentPhase === "failed" || paymentPhase === "dismissed"
                                      ? "Retry Payment"
                                      : "Proceed to Payment"}
                                  </>
                                )}
                              </button>
                            ) : null}

                            {order.paymentLiveEnabled && order.paymentIntegrationMode === "TEST" && (
                              <span className="co-source-pill">Razorpay Test Mode</span>
                            )}
                          </div>
                        )}
                      </>
                    )}
                    <dl className="co-order-meta-grid">
                      <div>
                        <dt>Order status</dt>
                        <dd>{order.orderStatus}</dd>
                      </div>
                      <div>
                        <dt>Payment status</dt>
                        <dd>{order.paymentStatus}</dd>
                      </div>
                      <div>
                        <dt>Reservation window</dt>
                        <dd>
                          {order.orderStatus === "PENDING_PAYMENT"
                            ? nowMs !== null
                              ? `${formatRemaining(order.reservationExpiresAt, nowMs)} (until ${formatDateTime(order.reservationExpiresAt)})`
                              : `Until ${formatDateTime(order.reservationExpiresAt)}`
                            : `Ended (${order.orderStatus})`}
                        </dd>
                      </div>
                      <div>
                        <dt>Payment gateway</dt>
                        <dd>
                          <CreditCard size={13} aria-hidden="true" style={{ display: "inline", marginRight: 5 }} />
                          {order.paymentLiveEnabled
                            ? `Razorpay Online (${order.paymentIntegrationMode === "LIVE" ? "Live" : "Test Mode"})`
                            : "Razorpay online only (disabled in Admin Integrations)"}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  {/* Line Items Snapshot */}
                  <section className="co-section" aria-labelledby="co-order-items-heading">
                    <div className="co-section-head">
                      <div className="co-section-title-wrap">
                        <span className="co-section-icon" aria-hidden="true">
                          <Package size={17} strokeWidth={1.75} />
                        </span>
                        <div>
                          <h2 className="co-section-title" id="co-order-items-heading">
                            Immutable order items snapshot
                          </h2>
                          <p className="co-section-desc">
                            Commercial SKU, HSN, GST rate, shipping weight, and allocated discounts captured at preparation.
                          </p>
                        </div>
                      </div>
                    </div>

                    <ul className="co-order-items" role="list">
                      {order.items.map((item) => (
                        <li key={item.id} className="co-order-item">
                          <div className="co-order-item-top">
                            <div>
                              {item.brandName && <p className="co-item-brand">{item.brandName}</p>}
                              <h3 className="co-order-item-name">{item.productName}</h3>
                              <p className="co-item-meta">
                                SKU: {item.sku}
                                {item.variationSummary ? ` · ${item.variationSummary}` : ""}
                                {item.packageInformation ? ` · ${item.packageInformation}` : ""}
                              </p>
                            </div>
                            <p className="co-order-item-total">{money(item.lineDiscountedGross)}</p>
                          </div>

                          <dl className="co-order-item-specs">
                            <div>
                              <dt>Qty × Effective price</dt>
                              <dd>
                                {item.quantity} × {money(item.unitEffectivePrice)}
                              </dd>
                            </div>
                            <div>
                              <dt>HSN &amp; GST rate (inclusive)</dt>
                              <dd>
                                {item.hsnCode} · {item.gstRate}%
                              </dd>
                            </div>
                            <div>
                              <dt>Taxable / Included GST</dt>
                              <dd>
                                {money(item.taxableAmount)} / {money(item.gstAmount)}
                              </dd>
                            </div>
                            <div>
                              <dt>Shipping weight</dt>
                              <dd>
                                {item.unitShippingWeightGrams} g × {item.quantity} = {item.lineShippingWeightGrams} g
                              </dd>
                            </div>
                            {Number(item.couponDiscountAllocated) > 0 && (
                              <div>
                                <dt>Allocated coupon discount</dt>
                                <dd>−{money(item.couponDiscountAllocated)}</dd>
                              </div>
                            )}
                          </dl>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Customer & Addresses */}
                  <section className="co-section" aria-labelledby="co-order-addrs-heading">
                    <div className="co-section-head">
                      <div className="co-section-title-wrap">
                        <span className="co-section-icon" aria-hidden="true">
                          <MapPin size={17} strokeWidth={1.75} />
                        </span>
                        <div>
                          <h2 className="co-section-title" id="co-order-addrs-heading">
                            Customer, delivery &amp; billing details
                          </h2>
                          <p className="co-section-desc">
                            Guest details captured with this order reference. See our{" "}
                            <Link href="/return-refund-policy" className="rv-text-link">Cancellation &amp; Refund Policy</Link>{" "}
                            and <Link href="/privacy-policy" className="rv-text-link">Privacy Policy</Link>.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="co-order-addr-grid">
                      <div className="co-order-addr">
                        <h3 className="co-order-subtitle">
                          <User size={14} aria-hidden="true" style={{ display: "inline", marginRight: 6 }} />
                          Contact information
                        </h3>
                        <p className="co-order-addr-lines">
                          <strong>{order.customer.fullName}</strong>
                          <br />
                          {order.customer.email}
                          <br />
                          +91 {order.customer.mobile}
                        </p>
                      </div>

                      <AddressBlock title="Delivery address" addr={order.deliveryAddress} />
                      <AddressBlock
                        title={order.billingSameAsDelivery ? "Billing address (same as delivery)" : "Billing address"}
                        addr={order.billingAddress}
                      />

                      {order.gst.requested && (
                        <div className="co-order-addr">
                          <h3 className="co-order-subtitle">Business GST invoice request</h3>
                          <p className="co-order-addr-lines">
                            <strong>{order.gst.businessLegalName}</strong>
                            <br />
                            GSTIN: {order.gst.gstin}
                          </p>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Customer Cancellation Request */}
                  <section className="co-section" aria-labelledby="co-order-cancel-heading">
                    <div className="co-section-head">
                      <div className="co-section-title-wrap">
                        <span className="co-section-icon" aria-hidden="true">
                          <Ban size={17} strokeWidth={1.75} />
                        </span>
                        <div>
                          <h2 className="co-section-title" id="co-order-cancel-heading">
                            Cancellation request
                          </h2>
                          <p className="co-section-desc">
                            Customer cancellation requests require owner or administrative approval before review completion.
                          </p>
                        </div>
                      </div>
                    </div>

                    {order.cancellationRequests.length > 0 && (
                      <ul className="co-order-cancel-list" role="list">
                        {order.cancellationRequests.map((req) => (
                          <li key={req.id} className="co-order-cancel-item">
                            <div className="co-order-cancel-head">
                              <span className="co-pending-pill">{req.status}</span>
                              <span className="co-order-cancel-time">{formatDateTime(req.requestedAt)}</span>
                            </div>
                            <p className="co-order-cancel-reason">{req.reason}</p>
                            {req.adminDecisionNote && (
                              <p className="co-order-cancel-note">Admin note: {req.adminDecisionNote}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {cancelSuccessMsg && (
                      <div className="co-validated-card" role="status" style={{ marginBottom: "1rem" }}>
                        <div className="co-validated-head">
                          <span className="co-validated-icon" aria-hidden="true">
                            <CheckCircle2 size={15} />
                          </span>
                          <p className="co-validated-title">Cancellation request recorded</p>
                        </div>
                        <p className="co-validated-copy">{cancelSuccessMsg}</p>
                      </div>
                    )}

                    {order.canRequestCancellation ? (
                      <form className="co-order-cancel-form" noValidate onSubmit={(e) => void handleCancellationSubmit(e)}>
                        <label className="co-label" htmlFor="co-cancel-reason">
                          Reason for cancellation <span className="co-req">*</span>
                        </label>
                        <textarea
                          id="co-cancel-reason"
                          className="co-input"
                          rows={3}
                          value={reason}
                          maxLength={cancellationLimits.reasonMax}
                          placeholder="Tell us why you want to request cancellation of this prepared order..."
                          onChange={(e) => {
                            setReason(e.target.value);
                            if (cancelError) setCancelError(null);
                          }}
                          style={{ height: "auto", paddingBlock: "0.7rem", resize: "vertical" }}
                        />
                        <div className="co-order-cancel-footer">
                          <span className="co-hint">
                            {reason.trim().length}/{cancellationLimits.reasonMax} characters
                          </span>
                          <button
                            type="submit"
                            className="co-secondary-btn"
                            disabled={cancelSubmitting}
                          >
                            {cancelSubmitting ? "Submitting request…" : "Request cancellation"}
                          </button>
                        </div>
                        {cancelError && (
                          <p className="co-error" role="alert">
                            {cancelError}
                          </p>
                        )}
                      </form>
                    ) : (
                      <p className="co-hint">
                        {order.cancellationRequests.some((r) => r.status === "PENDING_REVIEW")
                          ? "A cancellation request is currently pending administrative review."
                          : "New cancellation requests cannot be submitted in the current order status."}
                      </p>
                    )}
                  </section>

                  {/* Customer-facing Shipment & Tracking updates (manual courier entries) */}
                  {order.shipments && order.shipments.length > 0 && (
                    <section className="co-section" aria-labelledby="co-order-tracking-title">
                      <div className="co-section-head">
                        <span className="co-section-icon" aria-hidden="true">
                          <Package size={18} />
                        </span>
                        <div>
                          <h2 className="co-section-title" id="co-order-tracking-title">
                            Shipment &amp; tracking details
                          </h2>
                          <p className="co-section-copy">
                            Recorded manually by our dispatch team. Live courier webhook tracking activates when carrier APIs connect.
                          </p>
                        </div>
                      </div>
                      <div style={{ display: "grid", gap: "0.75rem" }}>
                        {order.shipments.map((s, idx) => {
                          const safeUrl =
                            s.trackingUrl && /^https?:\/\//i.test(s.trackingUrl) ? s.trackingUrl : null;
                          return (
                            <div
                              key={`${s.courierName}-${idx}`}
                              style={{
                                border: "1px solid #E2E6E8",
                                borderRadius: "0.75rem",
                                padding: "0.95rem 1.05rem",
                                background: "#FAFBFA",
                                fontSize: "0.9rem",
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                                <strong style={{ color: "#102B3F" }}>
                                  {s.courierName}
                                  {s.isReplacementShipment ? " (Replacement shipment)" : ""}
                                </strong>
                                <span style={{ fontSize: "0.75rem", color: "#64748B", background: "#EEF2F6", padding: "0.15rem 0.5rem", borderRadius: "999px" }}>
                                  {s.isManualEntry ? "Manual tracking entry" : "Carrier update"}
                                </span>
                              </div>
                              {s.trackingNumber && (
                                <p style={{ margin: "0.35rem 0 0", color: "#334155" }}>
                                  Tracking / AWB: <strong>{s.trackingNumber}</strong>
                                </p>
                              )}
                              <p style={{ margin: "0.35rem 0 0", color: "#64748B", fontSize: "0.82rem" }}>
                                {s.dispatchDate ? `Dispatched: ${formatDateTime(s.dispatchDate)}` : "Dispatch date pending"}
                                {s.estimatedDeliveryDate ? ` · Estimated delivery: ${formatDateTime(s.estimatedDeliveryDate)}` : ""}
                                {s.deliveredAt ? ` · Delivered: ${formatDateTime(s.deliveredAt)}` : ""}
                              </p>
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ display: "inline-block", marginTop: "0.5rem", color: "#102B3F", fontWeight: 600, textDecoration: "underline" }}
                                >
                                  Open courier tracking link
                                </a>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Customer-facing Status Timeline */}
                  {order.timeline && order.timeline.length > 0 && (
                    <section className="co-section" aria-labelledby="co-order-timeline-title">
                      <div className="co-section-head">
                        <span className="co-section-icon" aria-hidden="true">
                          <Clock size={18} />
                        </span>
                        <div>
                          <h2 className="co-section-title" id="co-order-timeline-title">
                            Order status history
                          </h2>
                        </div>
                      </div>
                      <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.65rem" }}>
                        {order.timeline.map((ev, idx) => (
                          <li
                            key={`${ev.createdAt}-${idx}`}
                            style={{
                              borderLeft: "2px solid #294B60",
                              paddingLeft: "0.85rem",
                              fontSize: "0.88rem",
                            }}
                          >
                            <div style={{ fontWeight: 600, color: "#102B3F" }}>{ev.orderStatus.replace(/_/g, " ")}</div>
                            {ev.reason && <div style={{ color: "#475569", marginTop: "0.15rem" }}>{ev.reason}</div>}
                            <div style={{ color: "#64748B", fontSize: "0.78rem", marginTop: "0.15rem" }}>{formatDateTime(ev.createdAt)}</div>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                </div>

                {/* Sticky Muted Sage Snapshot Summary */}
                <aside className="co-side-col" aria-labelledby="co-order-summary-title">
                  <section className="co-summary">
                    <div className="co-summary-head">
                      <div>
                        <p className="co-eyebrow">Prepared snapshot</p>
                        <h2 className="co-summary-title" id="co-order-summary-title">
                          Commercial summary
                        </h2>
                      </div>
                      <span className="co-summary-qty">{order.orderStatus}</span>
                    </div>

                    <dl className="co-totals" style={{ marginTop: "1rem" }}>
                      <div className="co-totals-row">
                        <dt>Product subtotal</dt>
                        <dd>{money(order.pricing.productSubtotal)}</dd>
                      </div>
                      {order.pricing.includedSaleSavings && (
                        <div className="co-totals-row co-totals-row--savings">
                          <dt>Sale savings included</dt>
                          <dd>{money(order.pricing.includedSaleSavings)}</dd>
                        </div>
                      )}
                      {order.pricing.couponCode && (
                        <>
                          <div className="co-totals-row co-totals-row--savings">
                            <dt>Coupon ({order.pricing.couponCode})</dt>
                            <dd>−{money(order.pricing.couponDiscount)}</dd>
                          </div>
                          <div className="co-totals-row">
                            <dt>Discounted product total</dt>
                            <dd>{money(order.pricing.discountedProductTotal)}</dd>
                          </div>
                        </>
                      )}
                      <div className="co-totals-row">
                        <dt>
                          <span>
                            <Scale size={13} aria-hidden="true" style={{ display: "inline", marginRight: 5 }} />
                            Shipping ({order.pricing.totalShippingWeightGrams} g)
                          </span>
                          <span className="co-totals-sub">
                            Slab {order.pricing.shippingSlabMinGrams}–{order.pricing.shippingSlabMaxGrams} g · Weight-based only
                          </span>
                        </dt>
                        <dd>{money(order.pricing.shippingCharge)}</dd>
                      </div>
                    </dl>

                    <div className="co-tax-breakdown">
                      <p className="co-tax-heading">
                        <Receipt size={13} aria-hidden="true" />
                        <span>GST breakdown ({order.pricing.taxSupplyType})</span>
                      </p>
                      <dl className="co-tax-list">
                        <div className="co-tax-item">
                          <dt>Taxable value</dt>
                          <dd>{money(order.pricing.taxableAmount)}</dd>
                        </div>
                        {Number(order.pricing.cgstAmount) > 0 && (
                          <div className="co-tax-item">
                            <dt>CGST</dt>
                            <dd>{money(order.pricing.cgstAmount)}</dd>
                          </div>
                        )}
                        {Number(order.pricing.sgstAmount) > 0 && (
                          <div className="co-tax-item">
                            <dt>SGST</dt>
                            <dd>{money(order.pricing.sgstAmount)}</dd>
                          </div>
                        )}
                        {Number(order.pricing.utgstAmount) > 0 && (
                          <div className="co-tax-item">
                            <dt>UTGST</dt>
                            <dd>{money(order.pricing.utgstAmount)}</dd>
                          </div>
                        )}
                        {Number(order.pricing.igstAmount) > 0 && (
                          <div className="co-tax-item">
                            <dt>IGST</dt>
                            <dd>{money(order.pricing.igstAmount)}</dd>
                          </div>
                        )}
                      </dl>
                      <p className="co-tax-note">All product prices include GST.</p>
                    </div>

                    <div className="co-grand">
                      <span className="co-grand-label">Payable total ({order.paymentStatus})</span>
                      <span className="co-grand-amount">{money(order.pricing.finalPayableAmount)}</span>
                      <p className="co-grand-note">
                        {isPaidFamily
                          ? `Payment verified via Razorpay (${order.paymentStatus}).`
                          : order.paymentLiveEnabled
                            ? `Order in ${order.orderStatus} awaiting online payment via Razorpay.`
                            : `Order created in ${order.orderStatus}. Online payments are currently disabled in Admin Integrations.`}
                      </p>
                    </div>
                  </section>

                  <div className="co-assist">
                    <span className="co-assist-icon" aria-hidden="true">
                      <Headset size={19} strokeWidth={1.55} />
                    </span>
                    <div>
                      <h2 className="co-assist-title">Need assistance?</h2>
                      <p className="co-assist-copy">Quote reference {order.orderReference} if contacting support.</p>
                      <Link href="/contact" className="co-assist-link">
                        Contact us
                      </Link>
                    </div>
                  </div>
                </aside>
              </div>
            </>
          )}
        </Container>
      </main>

      <footer className="co-footer">
        <Container className="co-footer-row">
          <span>© 2026 RV Brothers Business Consortium</span>
          <ul className="co-footer-links" role="list">
            <li><Link href="/terms-and-conditions">Terms &amp; Conditions</Link></li>
            <li><Link href="/privacy-policy">Privacy Policy</Link></li>
            <li><Link href="/shipping-policy">Shipping Policy</Link></li>
            <li><Link href="/return-refund-policy">Return &amp; Refund Policy</Link></li>
            <li><Link href="/contact">Contact Support</Link></li>
          </ul>
        </Container>
      </footer>
    </div>
  );
}
