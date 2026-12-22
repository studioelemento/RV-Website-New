import type { AdminBadgeTone } from "@/components/ui";
import type { CancellationRequestStatus, OrderStatus, PaymentStatus } from "@shared/orders";
import type { RefundStatus, ReturnCaseStatus } from "@shared/admin-orders";

export function formatOrderInr(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatOrderDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(dt) + " IST";
}

export function formatOrderDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

export function orderStatusTone(status: OrderStatus): AdminBadgeTone {
  switch (status) {
    case "DELIVERED":
      return "success";
    case "CONFIRMED":
    case "PROCESSING":
    case "PACKED":
    case "SHIPPED":
    case "OUT_FOR_DELIVERY":
      return "info";
    case "PENDING_PAYMENT":
      return "warning";
    case "CANCELLED":
    case "EXPIRED":
      return "danger";
    default:
      return "neutral";
  }
}

export function paymentStatusTone(status: PaymentStatus): AdminBadgeTone {
  switch (status) {
    case "PAID":
      return "success";
    case "PENDING":
    case "PROCESSING":
    case "PARTIALLY_REFUNDED":
      return "warning";
    case "FAILED":
    case "EXPIRED":
      return "danger";
    default:
      return "neutral";
  }
}

export function cancellationStatusTone(status: CancellationRequestStatus): AdminBadgeTone {
  switch (status) {
    case "APPROVED":
      return "success";
    case "PENDING_REVIEW":
    case "UNDER_REVIEW":
      return "warning";
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

export function returnStatusTone(status: ReturnCaseStatus): AdminBadgeTone {
  switch (status) {
    case "RESOLVED":
    case "APPROVED":
      return "success";
    case "RECEIVED":
    case "UNDER_REVIEW":
      return "warning";
    case "RESOLUTION_IN_PROGRESS":
      return "info";
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}

export function refundStatusTone(status: RefundStatus): AdminBadgeTone {
  switch (status) {
    case "COMPLETED":
      return "success";
    case "REQUESTED":
    case "APPROVED":
    case "AWAITING_INITIATION":
      return "warning";
    case "PROCESSING":
      return "info";
    case "FAILED":
    case "REJECTED":
      return "danger";
    default:
      return "neutral";
  }
}
