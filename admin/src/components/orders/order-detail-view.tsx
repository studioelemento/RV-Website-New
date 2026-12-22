"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  ORDER_LIFECYCLE_LABELS,
  PAYMENT_STATUS_LABELS,
  REFUND_STATUS_LABELS,
  RETURN_ISSUE_LABELS,
  RETURN_STATUS_LABELS,
  type AdminOrderDetailDto,
  type OrderLifecycleAction,
  type RefundType,
  type ReturnIssueCategory,
} from "@shared/admin-orders";
import {
  AdminButton,
  AdminConfirmationDialog,
  AdminPageHeader,
  AdminSectionPanel,
  AdminStatusBadge,
  useAdminToast,
} from "@/components/ui";
import {
  cancellationStatusTone,
  formatOrderDate,
  formatOrderDateTime,
  formatOrderInr,
  orderStatusTone,
  paymentStatusTone,
  refundStatusTone,
  returnStatusTone,
} from "./order-badges";

type TabId = "overview" | "activity" | "requests";

type StepState = "completed" | "current" | "upcoming";

export function OrderDetailView({
  orderId,
  canUpdateOrders,
  canCreateRefund,
  canManageReturns,
  initialFixtureMode,
}: {
  orderId: string;
  canUpdateOrders: boolean;
  canCreateRefund: boolean;
  canManageReturns: boolean;
  initialFixtureMode?: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [order, setOrder] = useState<AdminOrderDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [submitting, setSubmitting] = useState(false);

  // Confirm lifecycle transition
  const [pendingAction, setPendingAction] = useState<{
    action: OrderLifecycleAction;
    label: string;
  } | null>(null);
  const [actionNote, setActionNote] = useState("");

  // Shipment form
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [dispatchDate, setDispatchDate] = useState("");
  const [estDeliveryDate, setEstDeliveryDate] = useState("");
  const [shipmentNotes, setShipmentNotes] = useState("");
  const [editingShipment, setEditingShipment] = useState(false);

  // Internal note
  const [noteBody, setNoteBody] = useState("");

  // Return registration
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [retCategory, setRetCategory] = useState<ReturnIssueCategory>("DAMAGED");
  const [retReason, setRetReason] = useState("");
  const [retItemId, setRetItemId] = useState("");
  const [retQty, setRetQty] = useState("1");

  // Refund request
  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refType, setRefType] = useState<RefundType>("PARTIAL");
  const [refAmount, setRefAmount] = useState("");
  const [refReason, setRefReason] = useState("");

  const querySuffix = initialFixtureMode ? "?fixturePreview=1" : "";

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, { cache: "no-store" });
      const json = (await res.json()) as { ok?: boolean; data?: AdminOrderDetailDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        setError(json.error?.message || "Order not found.");
        return;
      }
      setOrder(json.data);
      const latestShip = json.data.shipments.find((s) => !s.isReplacementShipment);
      if (latestShip) {
        setCourierName(latestShip.courierName);
        setTrackingNumber(latestShip.trackingNumber ?? "");
        setTrackingUrl(latestShip.trackingUrl ?? "");
        setDispatchDate(latestShip.dispatchDate ? latestShip.dispatchDate.slice(0, 10) : "");
        setEstDeliveryDate(latestShip.estimatedDeliveryDate ? latestShip.estimatedDeliveryDate.slice(0, 10) : "");
        setShipmentNotes(latestShip.notes ?? "");
      }
      if (json.data.items[0] && !retItemId) setRetItemId(json.data.items[0].id);
      setRefAmount(json.data.pricing.remainingRefundableInr);
    } catch {
      setError("Network error while loading order details.");
    } finally {
      setLoading(false);
    }
  }, [orderId, retItemId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOrder();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOrder]);

  async function runTransition() {
    if (!order || !pendingAction) return;
    setSubmitting(true);
    try {
      let currentOrder = order;

      // Frontend-only bridge: hide CONFIRMED by advancing it through BEGIN_PROCESSING before MARK_PACKED.
      if (pendingAction.action === "MARK_PACKED" && currentOrder.orderStatus === "CONFIRMED") {
        const beginRes = await fetch(`/api/orders/${encodeURIComponent(currentOrder.id)}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "BEGIN_PROCESSING",
            expectedUpdatedAt: currentOrder.updatedAt,
            note: null,
          }),
        });
        const beginJson = (await beginRes.json()) as { ok?: boolean; data?: AdminOrderDetailDto; error?: { message?: string } };
        if (!beginRes.ok || !beginJson.ok || !beginJson.data) {
          pushToast({ tone: "danger", title: beginJson.error?.message || "Unable to advance order to Processing." });
          return;
        }
        currentOrder = beginJson.data;
        setOrder(currentOrder);
      }

      const res = await fetch(`/api/orders/${encodeURIComponent(currentOrder.id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: pendingAction.action,
          expectedUpdatedAt: currentOrder.updatedAt,
          note: actionNote.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminOrderDetailDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Order status update failed." });
        return;
      }
      setOrder(json.data);
      setPendingAction(null);
      setActionNote("");
      pushToast({ tone: "success", title: `Order moved to ${ORDER_LIFECYCLE_LABELS[json.data.orderStatus]}.` });
    } catch {
      pushToast({ tone: "danger", title: "Network error updating order status." });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitShipment(e: React.FormEvent, markShippedAfterSave: boolean) {
    e.preventDefault();
    if (!order) return;
    if (!courierName.trim()) {
      pushToast({ tone: "danger", title: "Courier name is required." });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/shipment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courierName: courierName.trim(),
          trackingNumber: trackingNumber.trim() || null,
          trackingUrl: trackingUrl.trim() || null,
          dispatchDate: dispatchDate ? `${dispatchDate}T09:00:00.000Z` : null,
          estimatedDeliveryDate: estDeliveryDate ? `${estDeliveryDate}T18:00:00.000Z` : null,
          notes: shipmentNotes.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminOrderDetailDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to save shipment details." });
        return;
      }
      setOrder(json.data);

      if (markShippedAfterSave) {
        const statusRes = await fetch(`/api/orders/${encodeURIComponent(json.data.id)}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "MARK_SHIPPED",
            expectedUpdatedAt: json.data.updatedAt,
            note: shipmentNotes.trim() || null,
          }),
        });
        const statusJson = (await statusRes.json()) as { ok?: boolean; data?: AdminOrderDetailDto; error?: { message?: string } };
        if (!statusRes.ok || !statusJson.ok || !statusJson.data) {
          pushToast({
            tone: "danger",
            title: statusJson.error?.message || "Shipment saved, but marking as shipped failed.",
          });
          return;
        }
        setOrder(statusJson.data);
        setEditingShipment(false);
        pushToast({ tone: "success", title: "Shipment details saved and order marked as Shipped." });
      } else {
        setEditingShipment(false);
        pushToast({ tone: "success", title: "Shipment details saved." });
      }
    } catch {
      pushToast({ tone: "danger", title: "Network error saving shipment details." });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!order || !noteBody.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: noteBody.trim() }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: AdminOrderDetailDto; error?: { message?: string } };
      if (!res.ok || !json.ok || !json.data) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to add internal note." });
        return;
      }
      setOrder(json.data);
      setNoteBody("");
      pushToast({ tone: "success", title: "Private internal note added." });
    } catch {
      pushToast({ tone: "danger", title: "Network error adding note." });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          issueCategory: retCategory,
          customerReason: retReason.trim(),
          items: [{ orderItemId: retItemId, quantity: Number(retQty || 1) }],
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to register return case." });
        return;
      }
      pushToast({ tone: "success", title: "Return / replacement case registered." });
      setShowReturnForm(false);
      setRetReason("");
      await loadOrder();
    } catch {
      pushToast({ tone: "danger", title: "Network error registering return case." });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          refundType: refType,
          requestedAmountInr: Number(refAmount),
          reason: refReason.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        pushToast({ tone: "danger", title: json.error?.message || "Unable to prepare refund request." });
        return;
      }
      pushToast({ tone: "success", title: "Refund request created pending financial approval." });
      setShowRefundForm(false);
      setRefReason("");
      await loadOrder();
    } catch {
      pushToast({ tone: "danger", title: "Network error creating refund request." });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !order) {
    return (
      <AdminSectionPanel>
        <p style={{ margin: 0, color: "var(--admin-muted)" }}>Loading order snapshot...</p>
      </AdminSectionPanel>
    );
  }

  if (error || !order) {
    return (
      <AdminSectionPanel>
        <p style={{ margin: 0, color: "#B91C1C" }}>{error || "Order not found."}</p>
        <div style={{ marginTop: "0.75rem" }}>
          <Link href={`/orders${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>
            Back to Orders
          </Link>
        </div>
      </AdminSectionPanel>
    );
  }

  const displayOrderStatusLabel =
    order.orderStatus === "CONFIRMED"
      ? ORDER_LIFECYCLE_LABELS.PROCESSING
      : ORDER_LIFECYCLE_LABELS[order.orderStatus];

  const isTerminalState = ["CANCELLED", "RETURNED", "EXPIRED"].includes(order.orderStatus);
  const isPaid = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(order.paymentStatus);
  const hasPendingCancellation = order.cancellationRequests.some((c) =>
    ["REQUESTED", "UNDER_REVIEW"].includes(c.status),
  );
  const cancelHoldMessage = hasPendingCancellation
    ? "Fulfilment is paused while a cancellation request is pending manual review."
    : null;

  const latestShipment = order.shipments.find((s) => !s.isReplacementShipment) ?? null;

  const processingAt =
    order.statusHistory.find((h) => h.orderStatus === "PROCESSING")?.createdAt ??
    order.confirmedAt ??
    null;

  const stepOrderMap: Record<string, number> = {
    PENDING_PAYMENT: 0,
    CONFIRMED: 1,
    PROCESSING: 1,
    PACKED: 2,
    SHIPPED: 3,
    OUT_FOR_DELIVERY: 3,
    DELIVERED: 4,
  };
  const currentStepIndex = isTerminalState ? -1 : (stepOrderMap[order.orderStatus] ?? -1);

  const getStepState = (index: number): StepState => {
    if (isTerminalState) {
      if (index === 0 && isPaid) return "completed";
      if (index === 1 && processingAt) return "completed";
      if (index === 2 && order.packedAt) return "completed";
      if (index === 3 && order.shippedAt) return "completed";
      if (index === 4 && order.deliveredAt) return "completed";
      return "upcoming";
    }
    if (index < currentStepIndex) return "completed";
    if (index === currentStepIndex) return index === 4 ? "completed" : "current";
    return "upcoming";
  };

  const steps: {
    index: number;
    key: string;
    label: string;
    timestamp: string | null;
    state: StepState;
  }[] = [
    {
      index: 0,
      key: "AWAITING_PAYMENT",
      label: "Awaiting Payment",
      timestamp: isPaid ? (order.confirmedAt ?? order.createdAt) : null,
      state: getStepState(0),
    },
    {
      index: 1,
      key: "PROCESSING",
      label: "Processing",
      timestamp: processingAt,
      state: getStepState(1),
    },
    {
      index: 2,
      key: "PACKED",
      label: "Packed",
      timestamp: order.packedAt,
      state: getStepState(2),
    },
    {
      index: 3,
      key: "SHIPPED",
      label: "Shipped",
      timestamp: order.shippedAt,
      state: getStepState(3),
    },
    {
      index: 4,
      key: "DELIVERED",
      label: "Delivered",
      timestamp: order.deliveredAt,
      state: getStepState(4),
    },
  ];

  const renderShipmentForm = (markShippedAfterSave: boolean) => (
    <form
      onSubmit={(e) => void submitShipment(e, markShippedAfterSave)}
      style={{ display: "grid", gap: "0.6rem", marginTop: "0.65rem" }}
    >
      <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem", fontWeight: 500 }}>
        Courier name *
        <input
          className="admin-input"
          required
          value={courierName}
          onChange={(e) => setCourierName(e.target.value)}
          placeholder="e.g., Blue Dart / DTDC / India Post"
        />
      </label>
      <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem", fontWeight: 500 }}>
        Tracking / AWB reference
        <input
          className="admin-input"
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.target.value)}
          placeholder="AWB / consignment number"
        />
      </label>
      <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem", fontWeight: 500 }}>
        Tracking URL (optional)
        <input
          type="url"
          className="admin-input"
          value={trackingUrl}
          onChange={(e) => setTrackingUrl(e.target.value)}
          placeholder="https://..."
        />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.55rem" }}>
        <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem", fontWeight: 500 }}>
          Dispatch date
          <input
            type="date"
            className="admin-input"
            value={dispatchDate}
            onChange={(e) => setDispatchDate(e.target.value)}
          />
        </label>
        <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem", fontWeight: 500 }}>
          Est. delivery
          <input
            type="date"
            className="admin-input"
            value={estDeliveryDate}
            onChange={(e) => setEstDeliveryDate(e.target.value)}
          />
        </label>
      </div>
      <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.8rem", fontWeight: 500 }}>
        Shipment notes
        <input
          className="admin-input"
          value={shipmentNotes}
          onChange={(e) => setShipmentNotes(e.target.value)}
          placeholder="Package count, dispatch notes..."
        />
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.15rem" }}>
        <AdminButton
          type="submit"
          variant="primary"
          size="sm"
          leftIcon={<Truck size={14} aria-hidden="true" />}
          disabled={submitting}
        >
          {markShippedAfterSave ? "Save & Mark as Shipped" : "Save Shipment Details"}
        </AdminButton>
        {!markShippedAfterSave && (
          <AdminButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => setEditingShipment(false)}
          >
            Cancel
          </AdminButton>
        )}
      </div>
    </form>
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
      {order.isPreviewFixtureOrder && (
        <div role="status" className="admin-alert admin-alert-warning">
          <AlertCircle size={18} aria-hidden="true" />
          <span><strong>Isolated Development Fixture Order</strong> — Used solely for testing and excluded from genuine analytics.</span>
        </div>
      )}

      <AdminPageHeader
        title={order.orderReference}
        description={`Placed ${formatOrderDateTime(order.createdAt)} · Immutable historical financial snapshot`}
        actions={
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
            <Link href={`/orders${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              <ArrowLeft size={14} aria-hidden="true" /> All Orders
            </Link>
            <AdminButton variant="secondary" size="sm" leftIcon={<RefreshCw size={14} aria-hidden="true" />} onClick={() => void loadOrder()}>
              Refresh
            </AdminButton>
          </div>
        }
      />

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
        <AdminStatusBadge tone={orderStatusTone(order.orderStatus === "CONFIRMED" ? "PROCESSING" : order.orderStatus)}>
          Order: {displayOrderStatusLabel}
        </AdminStatusBadge>
        <AdminStatusBadge tone={paymentStatusTone(order.paymentStatus)}>
          Payment: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
        </AdminStatusBadge>
        {Number(order.pricing.confirmedRefundedTotalInr) > 0 && (
          <AdminStatusBadge tone="neutral">
            Refunded: {formatOrderInr(order.pricing.confirmedRefundedTotalInr)}
          </AdminStatusBadge>
        )}
        {order.pricing.hasUnknownLegacyPartialRefund && (
          <AdminStatusBadge tone="warning">Legacy Partial Refund Unitemized</AdminStatusBadge>
        )}
      </div>

      {/* 3-Tab Bar: Fulfilment lives inside Overview as a step-by-step workflow */}
      <div role="tablist" aria-label="Order detail sections" className="admin-tabs">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "activity", label: `Activity (${order.statusHistory.length + order.notes.length})` },
            {
              id: "requests",
              label: `Requests (${order.cancellationRequests.length + order.returnCases.length + order.refunds.length})`,
            },
          ] as { id: TabId; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`admin-tab-btn${tab === t.id ? " is-active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1 — OVERVIEW */}
      {tab === "overview" && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.45fr) minmax(280px, 1fr)", gap: "1rem", alignItems: "start" }} className="admin-order-grid">
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
            <AdminSectionPanel title="Purchased Items (Immutable Snapshot)">
              <div style={{ display: "grid", gap: "0.75rem" }}>
                {order.items.map((item) => (
                  <div key={item.id} style={{ display: "flex", gap: "0.8rem", paddingBottom: "0.75rem", borderBottom: "1px solid var(--admin-border)", alignItems: "flex-start" }}>
                    <div style={{ width: 52, height: 52, borderRadius: "0.45rem", overflow: "hidden", background: "#F1F5F9", border: "1px solid var(--admin-border)", flexShrink: 0, display: "grid", placeItems: "center" }}>
                      {item.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.thumbnailUrl} alt={item.productName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        <Package size={18} style={{ color: "var(--admin-muted)" }} aria-hidden="true" />
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: "var(--admin-sidebar)" }}>{item.productName}</div>
                      <div style={{ fontSize: "0.79rem", color: "var(--admin-muted)", marginTop: "0.1rem" }}>
                        SKU: {item.sku}{item.variationSummary ? ` · ${item.variationSummary}` : ""} · HSN {item.hsnCode} · GST {item.gstRate}%
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#475569", marginTop: "0.2rem" }}>
                        Qty {item.quantity} × {formatOrderInr(item.unitEffectivePriceInr)}
                        {Number(item.couponDiscountAllocatedInr) > 0 && ` · Coupon −${formatOrderInr(item.couponDiscountAllocatedInr)}`}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", fontSize: "0.86rem", flexShrink: 0 }}>
                      <strong>{formatOrderInr(item.lineDiscountedGrossInr)}</strong>
                      <div style={{ fontSize: "0.74rem", color: "var(--admin-muted)" }}>Taxable {formatOrderInr(item.taxableAmountInr)}</div>
                    </div>
                  </div>
                ))}
              </div>

              <dl style={{ margin: "1rem 0 0", display: "grid", gap: "0.4rem", fontSize: "0.87rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Product subtotal (incl. GST)</dt><dd style={{ margin: 0 }}>{formatOrderInr(order.pricing.productSubtotalInr)}</dd></div>
                {Number(order.pricing.couponDiscountInr) > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#15803D" }}>
                    <dt>Coupon discount ({order.pricing.couponCode ?? "APPLIED"})</dt>
                    <dd style={{ margin: 0 }}>−{formatOrderInr(order.pricing.couponDiscountInr)}</dd>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.82rem" }}><dt>Taxable value</dt><dd style={{ margin: 0 }}>{formatOrderInr(order.pricing.productTaxableAmountInr)}</dd></div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--admin-muted)", fontSize: "0.82rem" }}>
                  <dt>GST included ({order.pricing.taxSupplyType})</dt>
                  <dd style={{ margin: 0 }}>{formatOrderInr(order.pricing.productTaxAmountInr)}</dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <dt>Weight-based shipping ({order.pricing.totalShippingWeightGrams} g · slab {order.pricing.shippingSlabMinGrams}–{order.pricing.shippingSlabMaxGrams} g)</dt>
                  <dd style={{ margin: 0 }}>{formatOrderInr(order.pricing.shippingChargeInr)}</dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--admin-border)", paddingTop: "0.55rem", fontWeight: 700, fontSize: "0.98rem" }}>
                  <dt>Original Order Total</dt><dd style={{ margin: 0 }}>{formatOrderInr(order.pricing.finalPayableAmountInr)}</dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                  <dt>Confirmed refunds</dt><dd style={{ margin: 0 }}>{formatOrderInr(order.pricing.confirmedRefundedTotalInr)}</dd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem", fontWeight: 600 }}>
                  <dt>Net collected amount</dt>
                  <dd style={{ margin: 0 }}>{order.pricing.netCollectedCalculable && order.pricing.netCollectedAmountInr ? formatOrderInr(order.pricing.netCollectedAmountInr) : "Unavailable"}</dd>
                </div>
              </dl>
            </AdminSectionPanel>

            <AdminSectionPanel title="Payment Attempts">
              <div style={{ display: "grid", gap: "0.6rem" }}>
                {order.paymentAttempts.map((pa) => (
                  <div key={pa.id} style={{ border: "1px solid var(--admin-border)", borderRadius: "0.5rem", padding: "0.7rem 0.85rem", fontSize: "0.84rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontWeight: 600 }}>
                        <CreditCard size={15} aria-hidden="true" /> {pa.gateway} · {formatOrderInr(pa.amountInr)}
                      </span>
                      <AdminStatusBadge tone={paymentStatusTone(pa.status)}>{PAYMENT_STATUS_LABELS[pa.status]}</AdminStatusBadge>
                    </div>
                    <div style={{ color: "var(--admin-muted)", fontSize: "0.78rem", marginTop: "0.3rem" }}>
                      Gateway Order: {pa.gatewayOrderId ?? "—"} · Payment ID: {pa.gatewayPaymentId ?? "—"}
                    </div>
                    {pa.failureReason && <div style={{ color: "#B91C1C", marginTop: "0.25rem", fontSize: "0.8rem" }}>{pa.failureReason}</div>}
                  </div>
                ))}
              </div>
            </AdminSectionPanel>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem", minWidth: 0 }}>
            <AdminSectionPanel title="Order Fulfilment">
              {isTerminalState && (
                <div
                  role="status"
                  className="admin-alert admin-alert-warning"
                  style={{ marginBottom: "0.85rem", fontSize: "0.82rem" }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
                  <span>
                    This order is <strong>{ORDER_LIFECYCLE_LABELS[order.orderStatus]}</strong>. Fulfilment progression is closed.
                  </span>
                </div>
              )}

              <ol
                aria-label="Order fulfilment steps"
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "grid",
                  gap: 0,
                }}
              >
                {steps.map((step, idx) => {
                  const isLast = idx === steps.length - 1;
                  const circleBg =
                    step.state === "completed"
                      ? "#16835F"
                      : step.state === "current"
                        ? "#102B3F"
                        : "#FFFFFF";
                  const circleBorder =
                    step.state === "completed"
                      ? "#16835F"
                      : step.state === "current"
                        ? "#102B3F"
                        : "#CBD5E1";
                  const circleColor = step.state === "upcoming" ? "#64748B" : "#FFFFFF";
                  const lineColor = step.state === "completed" ? "#16835F" : "#E2E6EB";

                  return (
                    <li
                      key={step.key}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "26px minmax(0, 1fr)",
                        gap: "0.75rem",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "999px",
                            background: circleBg,
                            border: `1.5px solid ${circleBorder}`,
                            color: circleColor,
                            display: "grid",
                            placeItems: "center",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {step.state === "completed" ? <Check size={13} strokeWidth={2.75} /> : idx + 1}
                        </span>
                        {!isLast && (
                          <span
                            aria-hidden="true"
                            style={{
                              width: 2,
                              flex: 1,
                              minHeight: "1.1rem",
                              background: lineColor,
                              margin: "0.2rem 0",
                            }}
                          />
                        )}
                      </div>

                      <div style={{ paddingBottom: isLast ? 0 : "1rem", minWidth: 0 }}>
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.35rem" }}>
                          <span
                            style={{
                              fontSize: "0.88rem",
                              fontWeight: step.state === "current" ? 700 : 600,
                              color: step.state === "upcoming" ? "var(--admin-muted)" : "var(--admin-text)",
                            }}
                          >
                            {step.label}
                          </span>
                          {step.timestamp && (
                            <span style={{ fontSize: "0.74rem", color: "var(--admin-muted)" }}>
                              {formatOrderDateTime(step.timestamp)}
                            </span>
                          )}
                        </div>

                        {/* Step 1: Awaiting Payment */}
                        {step.key === "AWAITING_PAYMENT" && step.state === "current" && (
                          <p style={{ margin: "0.3rem 0 0", fontSize: "0.8rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                            Waiting for customer payment. Once payment is received, status updates automatically to <strong>Processing</strong>.
                          </p>
                        )}

                        {/* Step 2: Processing */}
                        {step.key === "PROCESSING" && step.state === "current" && (
                          <div style={{ marginTop: "0.45rem", display: "grid", gap: "0.5rem" }}>
                            {cancelHoldMessage ? (
                              <div
                                role="status"
                                style={{
                                  background: "#FFFBEB",
                                  border: "1px solid #FCD34D",
                                  color: "#92400E",
                                  borderRadius: "0.45rem",
                                  padding: "0.55rem 0.7rem",
                                  fontSize: "0.79rem",
                                  lineHeight: 1.45,
                                }}
                              >
                                <div>{cancelHoldMessage}</div>
                                <button
                                  type="button"
                                  onClick={() => setTab("requests")}
                                  style={{
                                    marginTop: "0.35rem",
                                    background: "none",
                                    border: "none",
                                    padding: 0,
                                    color: "#92400E",
                                    fontWeight: 600,
                                    textDecoration: "underline",
                                    cursor: "pointer",
                                    fontSize: "0.79rem",
                                  }}
                                >
                                  Review Cancellation Request
                                </button>
                              </div>
                            ) : canUpdateOrders && isPaid ? (
                              <>
                                <p style={{ margin: 0, fontSize: "0.79rem", color: "var(--admin-muted)" }}>
                                  Prepare and pack the items, then mark this order as packed.
                                </p>
                                <div>
                                  <AdminButton
                                    variant="primary"
                                    size="sm"
                                    disabled={submitting}
                                    onClick={() => setPendingAction({ action: "MARK_PACKED", label: "Mark as Packed" })}
                                  >
                                    Mark as Packed
                                  </AdminButton>
                                </div>
                              </>
                            ) : null}
                          </div>
                        )}

                        {/* Step 3: Packed -> Collect shipment details and Mark as Shipped */}
                        {step.key === "PACKED" && step.state === "current" && (
                          <div style={{ marginTop: "0.45rem", display: "grid", gap: "0.45rem" }}>
                            {cancelHoldMessage ? (
                              <div
                                role="status"
                                style={{
                                  background: "#FFFBEB",
                                  border: "1px solid #FCD34D",
                                  color: "#92400E",
                                  borderRadius: "0.45rem",
                                  padding: "0.55rem 0.7rem",
                                  fontSize: "0.79rem",
                                  lineHeight: 1.45,
                                }}
                              >
                                <div>{cancelHoldMessage}</div>
                                <button
                                  type="button"
                                  onClick={() => setTab("requests")}
                                  style={{
                                    marginTop: "0.35rem",
                                    background: "none",
                                    border: "none",
                                    padding: 0,
                                    color: "#92400E",
                                    fontWeight: 600,
                                    textDecoration: "underline",
                                    cursor: "pointer",
                                    fontSize: "0.79rem",
                                  }}
                                >
                                  Review Cancellation Request
                                </button>
                              </div>
                            ) : canUpdateOrders && isPaid ? (
                              <div
                                style={{
                                  background: "#F8FAFC",
                                  border: "1px solid var(--admin-border)",
                                  borderRadius: "0.5rem",
                                  padding: "0.75rem",
                                }}
                              >
                                <div style={{ fontSize: "0.81rem", fontWeight: 600, color: "var(--admin-sidebar)" }}>
                                  Enter shipment details to mark as shipped
                                </div>
                                <p style={{ margin: "0.15rem 0 0", fontSize: "0.75rem", color: "var(--admin-muted)" }}>
                                  Manual tracking entries are labelled on guest order views.
                                </p>
                                {renderShipmentForm(true)}
                              </div>
                            ) : null}
                          </div>
                        )}

                        {/* Step 4: Shipped -> Show shipment summary + edit option + Confirm Delivery */}
                        {step.key === "SHIPPED" && (step.state === "current" || step.state === "completed") && (
                          <div style={{ marginTop: "0.4rem", display: "grid", gap: "0.5rem" }}>
                            {latestShipment && !editingShipment && (
                              <div
                                style={{
                                  background: "#F8FAFC",
                                  border: "1px solid var(--admin-border)",
                                  borderRadius: "0.45rem",
                                  padding: "0.6rem 0.7rem",
                                  fontSize: "0.79rem",
                                  display: "grid",
                                  gap: "0.2rem",
                                }}
                              >
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                                  <strong style={{ color: "var(--admin-sidebar)" }}>{latestShipment.courierName}</strong>
                                  {canUpdateOrders && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingShipment(true)}
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "0.25rem",
                                        background: "none",
                                        border: "none",
                                        padding: 0,
                                        color: "var(--admin-active)",
                                        fontSize: "0.75rem",
                                        fontWeight: 600,
                                        cursor: "pointer",
                                      }}
                                    >
                                      <Pencil size={12} aria-hidden="true" /> Edit
                                    </button>
                                  )}
                                </div>
                                {latestShipment.trackingNumber && (
                                  <div>AWB: <strong>{latestShipment.trackingNumber}</strong></div>
                                )}
                                {latestShipment.trackingUrl && (
                                  <a
                                    href={latestShipment.trackingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ color: "var(--admin-active)", fontWeight: 500, wordBreak: "break-all" }}
                                  >
                                    Track shipment
                                  </a>
                                )}
                                {(latestShipment.dispatchDate || latestShipment.estimatedDeliveryDate) && (
                                  <div style={{ color: "var(--admin-muted)" }}>
                                    {latestShipment.dispatchDate ? `Dispatched ${formatOrderDate(latestShipment.dispatchDate)}` : ""}
                                    {latestShipment.dispatchDate && latestShipment.estimatedDeliveryDate ? " · " : ""}
                                    {latestShipment.estimatedDeliveryDate ? `Est. ${formatOrderDate(latestShipment.estimatedDeliveryDate)}` : ""}
                                  </div>
                                )}
                                {latestShipment.notes && (
                                  <div style={{ color: "#475569" }}>{latestShipment.notes}</div>
                                )}
                              </div>
                            )}

                            {editingShipment && canUpdateOrders && (
                              <div
                                style={{
                                  background: "#F8FAFC",
                                  border: "1px solid var(--admin-border)",
                                  borderRadius: "0.5rem",
                                  padding: "0.7rem",
                                }}
                              >
                                <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--admin-sidebar)" }}>
                                  Update shipment details
                                </div>
                                {renderShipmentForm(false)}
                              </div>
                            )}

                            {step.state === "current" && canUpdateOrders && (
                              <div>
                                <AdminButton
                                  variant="primary"
                                  size="sm"
                                  disabled={submitting}
                                  onClick={() => setPendingAction({ action: "CONFIRM_DELIVERY", label: "Confirm Delivery" })}
                                >
                                  Confirm Delivery
                                </AdminButton>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Step 5: Delivered */}
                        {step.key === "DELIVERED" && step.state === "completed" && !isTerminalState && (
                          <p style={{ margin: "0.25rem 0 0", fontSize: "0.79rem", color: "#166534" }}>
                            Order fulfilment completed.
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </AdminSectionPanel>

            <AdminSectionPanel title="Customer & GST Details">
              {order.customer.piiRedacted ? (
                <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>
                  <strong>{order.customer.fullName}</strong> — Contact, address, and GST details require <code>orders.customer_pii</code> permission.
                </p>
              ) : (
                <div style={{ display: "grid", gap: "0.8rem", fontSize: "0.86rem" }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{order.customer.fullName}</div>
                    <div>{order.customer.email}</div>
                    <div>{order.customer.mobile}</div>
                  </div>
                  {order.deliveryAddress && (
                    <div style={{ borderTop: "1px solid var(--admin-border)", paddingTop: "0.65rem" }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--admin-muted)", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                        <MapPin size={13} aria-hidden="true" /> SHIPPING ADDRESS
                      </div>
                      <p style={{ margin: "0.3rem 0 0", lineHeight: 1.5 }}>
                        {order.deliveryAddress.recipientName}<br />
                        {order.deliveryAddress.addressLine1}{order.deliveryAddress.locality ? `, ${order.deliveryAddress.locality}` : ""}<br />
                        {order.deliveryAddress.city}, {order.deliveryAddress.stateName} ({order.deliveryAddress.stateCode}) — {order.deliveryAddress.postalCode}
                      </p>
                    </div>
                  )}
                  {order.billingAddress && (
                    <div style={{ borderTop: "1px solid var(--admin-border)", paddingTop: "0.65rem" }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--admin-muted)" }}>BILLING ADDRESS</div>
                      <p style={{ margin: "0.3rem 0 0", lineHeight: 1.5 }}>
                        {order.billingAddress.recipientName}<br />
                        {order.billingAddress.addressLine1}, {order.billingAddress.city} — {order.billingAddress.postalCode}
                      </p>
                    </div>
                  )}
                  {order.gst.requested && (
                    <div style={{ borderTop: "1px solid var(--admin-border)", paddingTop: "0.65rem" }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--admin-muted)" }}>BUSINESS GST INVOICE</div>
                      <div>{order.gst.businessLegalName ?? "—"}</div>
                      <div>GSTIN: <strong>{order.gst.gstin ?? "—"}</strong></div>
                    </div>
                  )}
                </div>
              )}
            </AdminSectionPanel>

            <AdminSectionPanel title="Accepted Policy Versions">
              <div style={{ display: "grid", gap: "0.35rem", fontSize: "0.82rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontWeight: 600, color: "var(--admin-sidebar)" }}>
                  <ShieldCheck size={15} aria-hidden="true" /> Acknowledged {formatOrderDateTime(order.acceptedPolicies.acknowledgedAt)}
                </div>
                <div>Terms: <strong>{order.acceptedPolicies.termsVersion}</strong></div>
                <div>Privacy: <strong>{order.acceptedPolicies.privacyPolicyVersion}</strong></div>
                <div>Shipping: <strong>{order.acceptedPolicies.shippingPolicyVersion ?? "—"}</strong></div>
                <div>Returns &amp; Refunds: <strong>{order.acceptedPolicies.returnRefundPolicyVersion ?? "—"}</strong></div>
              </div>
            </AdminSectionPanel>

            {order.couponRedemption && (
              <AdminSectionPanel title="Coupon Redemption">
                <div style={{ fontSize: "0.84rem", display: "grid", gap: "0.25rem" }}>
                  <div>Code: <strong>{order.couponRedemption.code}</strong></div>
                  <div>Status: <AdminStatusBadge tone="info">{order.couponRedemption.status}</AdminStatusBadge></div>
                  <div>Snapshot discount: {formatOrderInr(order.couponRedemption.discountAmountInr)}</div>
                </div>
              </AdminSectionPanel>
            )}
          </div>
        </div>
      )}

      {/* TAB 2 — ACTIVITY */}
      {tab === "activity" && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(260px, 1fr)", gap: "1rem", alignItems: "start" }} className="admin-order-grid">
          <AdminSectionPanel title="Chronological Order Activity">
            <div style={{ display: "grid", gap: "0.65rem" }}>
              {order.statusHistory.map((h) => (
                <div key={h.id} style={{ borderLeft: "2px solid var(--admin-active)", paddingLeft: "0.75rem", fontSize: "0.85rem" }}>
                  <div style={{ fontWeight: 600, color: "var(--admin-sidebar)" }}>
                    {ORDER_LIFECYCLE_LABELS[h.orderStatus]} · {PAYMENT_STATUS_LABELS[h.paymentStatus]}
                  </div>
                  {h.reason && <div style={{ color: "#334155", marginTop: "0.15rem" }}>{h.reason}</div>}
                  <div style={{ fontSize: "0.76rem", color: "var(--admin-muted)", marginTop: "0.15rem" }}>
                    <Clock size={12} style={{ display: "inline", marginRight: 4 }} aria-hidden="true" />
                    {formatOrderDateTime(h.createdAt)} · {h.actorEmail ?? h.actorType}{h.customerFacing ? " · Customer-visible" : " · Internal"}
                  </div>
                </div>
              ))}
            </div>
          </AdminSectionPanel>

          <AdminSectionPanel title="Private Internal Notes">
            {canUpdateOrders && (
              <form onSubmit={submitNote} style={{ display: "grid", gap: "0.55rem", marginBottom: "0.9rem" }}>
                <textarea className="admin-input" rows={3} placeholder="Append private internal note (never visible to customers)..." value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
                <AdminButton type="submit" variant="primary" size="sm" leftIcon={<FileText size={14} aria-hidden="true" />} disabled={submitting}>
                  Add Internal Note
                </AdminButton>
              </form>
            )}
            <div style={{ display: "grid", gap: "0.6rem" }}>
              {order.notes.length === 0 ? (
                <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--admin-muted)" }}>No internal notes yet.</p>
              ) : (
                order.notes.map((n) => (
                  <div key={n.id} style={{ background: "#F8FAFC", border: "1px solid var(--admin-border)", borderRadius: "0.45rem", padding: "0.65rem 0.75rem", fontSize: "0.84rem" }}>
                    <p style={{ margin: 0 }}>{n.content}</p>
                    <div style={{ fontSize: "0.74rem", color: "var(--admin-muted)", marginTop: "0.3rem" }}>
                      {n.actorEmail ?? "Admin"} · {formatOrderDateTime(n.createdAt)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </AdminSectionPanel>
        </div>
      )}

      {/* TAB 4 — REQUESTS */}
      {tab === "requests" && (
        <div style={{ display: "grid", gap: "1rem" }}>
          <AdminSectionPanel title="Cancellation Requests">
            {order.cancellationRequests.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>No cancellation requests recorded for this order.</p>
            ) : (
              order.cancellationRequests.map((c) => (
                <div key={c.id} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", padding: "0.6rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.86rem" }}>
                  <div>
                    <AdminStatusBadge tone={cancellationStatusTone(c.status)}>{c.status.replace(/_/g, " ")}</AdminStatusBadge>
                    <span style={{ marginLeft: "0.5rem" }}>{c.reason}</span>
                    {c.refundReference && <div style={{ fontSize: "0.78rem", color: "var(--admin-muted)", marginTop: "0.2rem" }}>Linked refund: {c.refundReference}</div>}
                  </div>
                  <Link href={`/orders/cancellations${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>
                    Open Queue
                  </Link>
                </div>
              ))
            )}
          </AdminSectionPanel>

          <AdminSectionPanel
            title="Returns & Replacements"
            actions={
              canManageReturns && ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"].includes(order.orderStatus) ? (
                <AdminButton variant="secondary" size="sm" leftIcon={<Plus size={14} aria-hidden="true" />} onClick={() => setShowReturnForm((v) => !v)}>
                  Register Return Case
                </AdminButton>
              ) : undefined
            }
          >
            {showReturnForm && (
              <form onSubmit={submitReturn} style={{ display: "grid", gap: "0.65rem", marginBottom: "1rem", padding: "0.85rem", background: "#F8FAFC", borderRadius: "0.5rem", border: "1px solid var(--admin-border)" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.6rem" }}>
                  <select aria-label="Issue category" className="admin-input" value={retCategory} onChange={(e) => setRetCategory(e.target.value as ReturnIssueCategory)}>
                    {(Object.keys(RETURN_ISSUE_LABELS) as ReturnIssueCategory[]).map((k) => (
                      <option key={k} value={k}>{RETURN_ISSUE_LABELS[k]}</option>
                    ))}
                  </select>
                  <select aria-label="Affected order item" className="admin-input" value={retItemId} onChange={(e) => setRetItemId(e.target.value)}>
                    {order.items.map((it) => (
                      <option key={it.id} value={it.id}>{it.sku} (max {it.quantity - it.alreadyClaimedReturnQty})</option>
                    ))}
                  </select>
                  <input type="number" min={1} className="admin-input" aria-label="Claim quantity" value={retQty} onChange={(e) => setRetQty(e.target.value)} />
                </div>
                <textarea className="admin-input" required rows={2} placeholder="Customer issue reason (minimum 10 characters)..." value={retReason} onChange={(e) => setRetReason(e.target.value)} />
                <div>
                  <AdminButton type="submit" variant="primary" size="sm" disabled={submitting}>Submit Return Case</AdminButton>
                </div>
              </form>
            )}
            {order.returnCases.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>No return or replacement cases opened.</p>
            ) : (
              order.returnCases.map((rc) => (
                <div key={rc.id} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", padding: "0.6rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.86rem" }}>
                  <div>
                    <strong>{rc.caseReference}</strong> · <AdminStatusBadge tone={returnStatusTone(rc.status)}>{RETURN_STATUS_LABELS[rc.status]}</AdminStatusBadge> · {RETURN_ISSUE_LABELS[rc.issueCategory]}
                  </div>
                  <Link href={`/orders/returns${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>
                    Manage Case
                  </Link>
                </div>
              ))
            )}
          </AdminSectionPanel>

          <AdminSectionPanel
            title="Refund Obligations"
            actions={
              canCreateRefund && ["PAID", "PARTIALLY_REFUNDED"].includes(order.paymentStatus) && Number(order.pricing.remainingRefundableInr) > 0 ? (
                <AdminButton variant="secondary" size="sm" leftIcon={<RotateCcw size={14} aria-hidden="true" />} onClick={() => setShowRefundForm((v) => !v)}>
                  Prepare Refund
                </AdminButton>
              ) : undefined
            }
          >
            {showRefundForm && (
              <form onSubmit={submitRefund} style={{ display: "grid", gap: "0.65rem", marginBottom: "1rem", padding: "0.85rem", background: "#F8FAFC", borderRadius: "0.5rem", border: "1px solid var(--admin-border)" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.6rem" }}>
                  <select aria-label="Refund type" className="admin-input" value={refType} onChange={(e) => {
                    const next = e.target.value as RefundType;
                    setRefType(next);
                    if (next === "FULL") setRefAmount(order.pricing.remainingRefundableInr);
                  }}>
                    <option value="PARTIAL">Partial Refund</option>
                    <option value="FULL">Full Refund ({formatOrderInr(order.pricing.remainingRefundableInr)})</option>
                  </select>
                  <input type="number" step="0.01" required className="admin-input" aria-label="Refund amount (INR)" value={refAmount} onChange={(e) => setRefAmount(e.target.value)} />
                </div>
                <input type="text" required className="admin-input" placeholder="Refund reason (required)..." value={refReason} onChange={(e) => setRefReason(e.target.value)} />
                <div>
                  <AdminButton type="submit" variant="primary" size="sm" disabled={submitting}>Create Refund Request</AdminButton>
                </div>
              </form>
            )}
            {order.refunds.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>No refund records for this order.</p>
            ) : (
              order.refunds.map((rf) => (
                <div key={rf.id} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", padding: "0.6rem 0", borderBottom: "1px solid var(--admin-border)", fontSize: "0.86rem" }}>
                  <div>
                    <strong>{rf.refundReference}</strong> · <AdminStatusBadge tone={refundStatusTone(rf.status)}>{REFUND_STATUS_LABELS[rf.status]}</AdminStatusBadge> · {formatOrderInr(rf.approvedAmountInr ?? rf.requestedAmountInr)}
                    {rf.initiationDeadlineAt && <span style={{ marginLeft: "0.5rem", fontSize: "0.78rem", color: "var(--admin-muted)" }}>Due {formatOrderDate(rf.initiationDeadlineAt)}</span>}
                  </div>
                  <Link href={`/orders/refunds${querySuffix}`} className="admin-btn admin-btn-secondary admin-btn-sm" style={{ textDecoration: "none" }}>
                    Inspect
                  </Link>
                </div>
              ))
            )}
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", paddingTop: "0.25rem" }}>
              <Link
                href={`/orders/invoices${querySuffix}`}
                className="admin-btn admin-btn-secondary admin-btn-sm"
                style={{ textDecoration: "none" }}
              >
                Open Invoices &amp; Credit Notes
              </Link>
            </div>
          </AdminSectionPanel>
        </div>
      )}

      <AdminConfirmationDialog
        open={Boolean(pendingAction)}
        onClose={() => { setPendingAction(null); setActionNote(""); }}
        onConfirm={() => void runTransition()}
        title={pendingAction ? `${pendingAction.label}?` : "Confirm"}
        message={`Confirm transitioning ${order.orderReference} from ${displayOrderStatusLabel} via ${pendingAction?.label ?? "action"}. This change will be recorded in the order timeline and audit log.`}
        confirmLabel={pendingAction?.label ?? "Confirm"}
        loading={submitting}
      />
    </div>
  );
}
