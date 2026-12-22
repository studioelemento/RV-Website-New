import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { AdminProfileDto } from "@shared/admin";
import type { IntegrationMode } from "@shared/admin-integrations";
import type {
  AdminPaymentsOverviewDto,
  RazorpayCheckoutInitDto,
} from "@shared/payments";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { findOrderByReference } from "@/db/orders";
import { hashSessionToken } from "@/security/cart-session";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import {
  assertPaymentAttemptModeMatch,
  getRazorpayActiveMode,
  resolveRazorpayCredentials,
} from "@/services/admin/integrations";
import {
  approveOrDecideAdminRefund,
  decimalToPaise,
  recordVerifiedProviderRefundOutcome,
} from "@/services/admin/order-refunds";
import { recordVerifiedOrderPayment } from "@/services/orders/orders";
import { paiseToDecimal } from "@/services/commercial/tax";

type ServiceError = { ok: false; status: number; code: string; message: string };

function safeTimingEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a.trim().toLowerCase(), "hex");
    const bb = Buffer.from(b.trim().toLowerCase(), "hex");
    return ba.length > 0 && ba.length === bb.length && timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/**
 * Plug-and-play readiness check backed directly by Admin Integrations DB (`DB > ENV`, fail closed).
 * Never exposes secrets or causes a rebuild when the administrator activates Razorpay.
 */
export async function getRazorpayCheckoutReadiness(
  db: PrismaClient = getPrisma(),
): Promise<{ ready: boolean; mode: IntegrationMode; reason: string | null }> {
  const runtime = await getRazorpayActiveMode(db);
  if (!runtime.isEnabled) {
    return {
      ready: false,
      mode: runtime.mode,
      reason: "Online payments are currently disabled in Admin Integrations.",
    };
  }
  const creds = await resolveRazorpayCredentials(runtime.mode, db);
  if (!creds.ok) {
    return {
      ready: false,
      mode: runtime.mode,
      reason: creds.message,
    };
  }
  return { ready: true, mode: runtime.mode, reason: null };
}

function assertMerchantAccountMatch(
  attemptKeyIdHint: string | null | undefined,
  resolvedKeyIdHint: string,
): ServiceError | null {
  if (attemptKeyIdHint && resolvedKeyIdHint && attemptKeyIdHint !== resolvedKeyIdHint) {
    return {
      ok: false,
      status: 409,
      code: "MERCHANT_KEY_MISMATCH",
      message:
        "This payment attempt belongs to a different Razorpay merchant Key ID. Restore the matching account credentials to reconcile it safely.",
    };
  }
  return null;
}

export function computeRazorpayCheckoutSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  keySecret: string,
): string {
  return createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
}

export function computeRazorpayWebhookSignature(
  rawBody: string,
  webhookSecret: string,
): string {
  return createHmac("sha256", webhookSecret).update(rawBody, "utf8").digest("hex");
}

function sha256Hex(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

function razorpayAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64")}`;
}

async function loadProtectedOrder(
  orderReference: string,
  rawAccessToken: string | null | undefined,
  db: PrismaClient,
) {
  if (!rawAccessToken || !rawAccessToken.trim()) return null;
  const order = await findOrderByReference(orderReference.trim(), db);
  if (!order) return null;
  const expectedHash = order.guestAccessTokenHash;
  const submittedHash = hashSessionToken(rawAccessToken.trim());
  if (!safeTimingEqualHex(expectedHash, submittedHash)) return null;
  return order;
}

/**
 * Creates a server-authoritative Razorpay order using the encrypted Admin Integrations
 * credentials (`DB > ENV`, fail closed on decryption error). Never trusts client amounts.
 */
export async function createRazorpayOrderForPayment(
  params: {
    orderReference: string;
    guestAccessToken: string | null | undefined;
    idempotencyKey?: string | null;
  },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; checkout: RazorpayCheckoutInitDto } | ServiceError> {
  const order = await loadProtectedOrder(params.orderReference, params.guestAccessToken, db);
  if (!order) {
    return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found or access denied." };
  }
  if (order.orderStatus !== "PENDING_PAYMENT" || order.paymentStatus !== "PENDING") {
    return {
      ok: false,
      status: 422,
      code: "ORDER_NOT_PAYABLE",
      message: `Order cannot accept payment in status ${order.orderStatus} / ${order.paymentStatus}.`,
    };
  }
  if (order.reservationExpiresAt <= now) {
    return {
      ok: false,
      status: 422,
      code: "RESERVATION_EXPIRED",
      message: "Your stock reservation window has expired. Please place a fresh order.",
    };
  }

  const runtime = await getRazorpayActiveMode(db);
  if (!runtime.isEnabled) {
    return {
      ok: false,
      status: 503,
      code: "PAYMENTS_DISABLED",
      message: "Online Razorpay payments are currently disabled in Admin Integrations.",
    };
  }

  const creds = await resolveRazorpayCredentials(runtime.mode, db);
  if (!creds.ok) {
    return { ok: false, status: 503, code: creds.code, message: creds.message };
  }

  const amountPaise = decimalToPaise(order.finalPayableAmountInr);
  if (amountPaise <= 0) {
    return { ok: false, status: 422, code: "INVALID_ORDER_AMOUNT", message: "Order payable amount must be positive." };
  }

  // Reuse an existing PENDING attempt for the exact same idempotencyKey OR recent active attempt
  // (protects against rapid duplicate clicks creating orphaned Razorpay orders).
  const existingByKey = params.idempotencyKey?.trim()
    ? await db.paymentAttempt.findUnique({ where: { idempotencyKey: params.idempotencyKey.trim() } })
    : null;
  const reusableAttempt =
    existingByKey && existingByKey.orderId === order.id && existingByKey.gatewayOrderId
      ? existingByKey
      : await db.paymentAttempt.findFirst({
          where: {
            orderId: order.id,
            status: "PENDING",
            integrationMode: runtime.mode,
            amountInr: order.finalPayableAmountInr,
            gatewayOrderId: { not: null },
            createdAt: { gte: new Date(now.getTime() - 10 * 60 * 1000) },
          },
          orderBy: { createdAt: "desc" },
        });
  if (reusableAttempt && reusableAttempt.gatewayOrderId) {
    const modeCheck = assertPaymentAttemptModeMatch(reusableAttempt.integrationMode, runtime.mode);
    if (!modeCheck.ok) {
      return { ok: false, status: 409, code: modeCheck.code, message: modeCheck.message };
    }
    const keyErr = assertMerchantAccountMatch(reusableAttempt.providerKeyIdHint, creds.keyIdHint);
    if (keyErr) return keyErr;
    return {
      ok: true,
      checkout: {
        paymentAttemptId: reusableAttempt.id,
        orderReference: order.orderReference,
        razorpayOrderId: reusableAttempt.gatewayOrderId,
        keyId: creds.keyId,
        amountPaise,
        currency: "INR",
        mode: runtime.mode,
        customerPrefill: {
          name: order.customerName,
          email: order.customerEmail,
          contact: order.customerMobile,
        },
        reservationExpiresAt: order.reservationExpiresAt.toISOString(),
      },
    };
  }

  let gatewayOrderId: string;
  try {
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: razorpayAuthHeader(creds.keyId, creds.keySecret),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: order.currency,
        receipt: order.orderReference,
        notes: {
          orderReference: order.orderReference,
          environment: runtime.mode,
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        code: "PROVIDER_ORDER_CREATION_FAILED",
        message: `Razorpay order creation failed (HTTP ${res.status}).`,
      };
    }
    const payload = (await res.json()) as { id?: string; amount?: number; currency?: string };
    if (!payload.id || typeof payload.id !== "string") {
      return {
        ok: false,
        status: 502,
        code: "PROVIDER_INVALID_RESPONSE",
        message: "Razorpay returned an unexpected order creation response.",
      };
    }
    if (payload.amount !== undefined && payload.amount !== amountPaise) {
      return {
        ok: false,
        status: 502,
        code: "PROVIDER_AMOUNT_MISMATCH",
        message: "Provider order amount does not match server-calculated order total.",
      };
    }
    gatewayOrderId = payload.id;
  } catch {
    return {
      ok: false,
      status: 502,
      code: "PROVIDER_NETWORK_ERROR",
      message: "Unable to reach Razorpay to initiate payment.",
    };
  }

  const attempt = await db.paymentAttempt.create({
    data: {
      orderId: order.id,
      gateway: "RAZORPAY",
      status: "PENDING",
      amountInr: order.finalPayableAmountInr,
      currency: order.currency,
      idempotencyKey: params.idempotencyKey?.trim() || null,
      gatewayOrderId,
      integrationMode: runtime.mode,
      providerKeyIdHint: creds.keyIdHint,
    },
  });

  return {
    ok: true,
    checkout: {
      paymentAttemptId: attempt.id,
      orderReference: order.orderReference,
      razorpayOrderId: gatewayOrderId,
      keyId: creds.keyId,
      amountPaise,
      currency: "INR",
      mode: runtime.mode,
      customerPrefill: {
        name: order.customerName,
        email: order.customerEmail,
        contact: order.customerMobile,
      },
      reservationExpiresAt: order.reservationExpiresAt.toISOString(),
    },
  };
}

/**
 * Verifies Razorpay Standard Checkout HMAC-SHA256 signature AND confirms payment capture
 * directly via authenticated provider lookup (`GET /v1/payments/{id}`) using the exact
 * environment pinned to the PaymentAttempt.
 */
export async function verifyRazorpayCheckoutSignature(
  params: {
    orderReference: string;
    guestAccessToken: string | null | undefined;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; outcome: string; idempotent: boolean } | ServiceError> {
  const order = await loadProtectedOrder(params.orderReference, params.guestAccessToken, db);
  if (!order) {
    return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found or access denied." };
  }

  const attempt = await db.paymentAttempt.findFirst({
    where: { orderId: order.id, gatewayOrderId: params.razorpayOrderId.trim() },
  });
  if (!attempt) {
    return { ok: false, status: 404, code: "PAYMENT_ATTEMPT_NOT_FOUND", message: "Matching payment attempt not found." };
  }

  // Always use the PaymentAttempt's pinned environment & merchant account
  const mode: IntegrationMode = attempt.integrationMode ?? (await getRazorpayActiveMode(db)).mode;
  const creds = await resolveRazorpayCredentials(mode, db);
  if (!creds.ok) {
    return { ok: false, status: 503, code: creds.code, message: creds.message };
  }
  const keyErr = assertMerchantAccountMatch(attempt.providerKeyIdHint, creds.keyIdHint);
  if (keyErr) return keyErr;

  const expectedSig = computeRazorpayCheckoutSignature(
    params.razorpayOrderId.trim(),
    params.razorpayPaymentId.trim(),
    creds.keySecret,
  );
  if (!safeTimingEqualHex(expectedSig, params.razorpaySignature)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PAYMENT_SIGNATURE",
      message: "Payment signature verification failed.",
    };
  }

  // Server-authoritative capture & amount verification via Razorpay API
  let paidAmountPaise: number;
  let paidCurrency: string;
  let paymentStatusStr: string;
  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(params.razorpayPaymentId.trim())}`, {
      method: "GET",
      headers: { Authorization: razorpayAuthHeader(creds.keyId, creds.keySecret) },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        code: "PROVIDER_LOOKUP_FAILED",
        message: `Unable to verify payment status with Razorpay (HTTP ${res.status}).`,
      };
    }
    const p = (await res.json()) as {
      id?: string;
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };
    if (p.order_id && p.order_id !== params.razorpayOrderId.trim()) {
      return {
        ok: false,
        status: 400,
        code: "ORDER_ID_MISMATCH",
        message: "Verified payment does not belong to this Razorpay order.",
      };
    }
    paidAmountPaise = Number(p.amount ?? -1);
    paidCurrency = String(p.currency ?? "INR").toUpperCase();
    paymentStatusStr = String(p.status ?? "").toLowerCase();
  } catch {
    return {
      ok: false,
      status: 502,
      code: "PROVIDER_NETWORK_ERROR",
      message: "Network error verifying payment with Razorpay.",
    };
  }

  if (paymentStatusStr !== "captured") {
    return {
      ok: false,
      status: 422,
      code: "PAYMENT_NOT_CAPTURED",
      message: `Payment status is '${paymentStatusStr || "unknown"}'; awaiting capture confirmation.`,
    };
  }

  const paidAmountInr = paiseToDecimal(paidAmountPaise);
  const result = await recordVerifiedOrderPayment(
    {
      orderId: order.id,
      paymentAttemptId: attempt.id,
      gatewayOrderId: params.razorpayOrderId.trim(),
      gatewayPaymentId: params.razorpayPaymentId.trim(),
      paidAmountInr,
      currency: paidCurrency,
    },
    db,
    now,
  );

  if (result.kind === "amount_mismatch") {
    return { ok: false, status: 400, code: "AMOUNT_MISMATCH", message: "Captured amount does not match order payable total." };
  }
  if (result.kind === "currency_mismatch") {
    return { ok: false, status: 400, code: "CURRENCY_MISMATCH", message: "Captured currency does not match order currency." };
  }

  return {
    ok: true,
    outcome: result.kind,
    idempotent: result.kind === "already_processed",
  };
}

/**
 * Records a failed or dismissed checkout attempt without cancelling the order,
 * preserving retry eligibility while the stock reservation remains active.
 */
export async function recordRazorpayCheckoutFailure(
  params: {
    orderReference: string;
    guestAccessToken: string | null | undefined;
    razorpayOrderId: string;
    reason?: string | null;
  },
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; status: "FAILED" | "NOOP" } | ServiceError> {
  const order = await loadProtectedOrder(params.orderReference, params.guestAccessToken, db);
  if (!order) {
    return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found or access denied." };
  }
  // Never mark a failure against an order that has already been paid or captured
  if (order.paymentStatus === "PAID" || order.paymentStatus === "PARTIALLY_REFUNDED" || order.paymentStatus === "REFUNDED") {
    return { ok: true, status: "NOOP" };
  }
  const attempt = await db.paymentAttempt.findFirst({
    where: { orderId: order.id, gatewayOrderId: params.razorpayOrderId.trim() },
  });
  if (!attempt || attempt.status === "PAID" || attempt.stockDeductedAt !== null) {
    return { ok: true, status: "NOOP" };
  }
  // Conditional atomic update so concurrent webhook confirmation can never be downgraded to FAILED
  const updated = await db.paymentAttempt.updateMany({
    where: {
      id: attempt.id,
      status: { in: ["PENDING", "PROCESSING"] },
      stockDeductedAt: null,
    },
    data: {
      status: "FAILED",
      failureReason: (params.reason?.trim() || "Payment failed or dismissed by customer.").slice(0, 500),
    },
  });
  return { ok: true, status: updated.count > 0 ? "FAILED" : "NOOP" };
}

/**
 * Processes an incoming Razorpay webhook (`TEST` or `LIVE` endpoint) with:
 * - Strict endpoint-to-environment isolation.
 * - HMAC-SHA256 verification against current webhook secret (plus 24h previous secret grace window).
 * - Durable idempotency via `PaymentWebhookEvent` (`@@unique([provider, eventId])`).
 * - Safe handling of duplicate, out-of-order, late captured payment, and refund outcomes.
 */
export async function processRazorpayWebhook(
  params: {
    mode: IntegrationMode;
    rawBody: string;
    signatureHeader: string | null | undefined;
    eventIdHeader?: string | null;
  },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; duplicate: boolean; outcome: string; eventId: string } | ServiceError> {
  const creds = await resolveRazorpayCredentials(params.mode, db);
  if (!creds.ok) {
    return { ok: false, status: 503, code: creds.code, message: creds.message };
  }

  const candidateSecrets = [creds.webhookSecret, creds.previousWebhookSecret].filter(
    (s): s is string => Boolean(s && s.trim()),
  );
  if (candidateSecrets.length === 0) {
    return {
      ok: false,
      status: 503,
      code: "WEBHOOK_SECRET_UNCONFIGURED",
      message: `Razorpay ${params.mode} webhook secret is not configured.`,
    };
  }

  const sig = params.signatureHeader?.trim() ?? "";
  const verified = candidateSecrets.some((sec) =>
    safeTimingEqualHex(computeRazorpayWebhookSignature(params.rawBody, sec), sig),
  );
  if (!verified) {
    return { ok: false, status: 400, code: "INVALID_WEBHOOK_SIGNATURE", message: "Invalid webhook signature." };
  }

  let parsed: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; status?: string; error_description?: string } };
      order?: { entity?: { id?: string; amount?: number; amount_paid?: number; currency?: string; receipt?: string } };
      refund?: { entity?: { id?: string; payment_id?: string; amount?: number; status?: string; receipt?: string; notes?: { refundReference?: string } } };
    };
  };
  try {
    parsed = JSON.parse(params.rawBody);
  } catch {
    return { ok: false, status: 400, code: "INVALID_WEBHOOK_JSON", message: "Webhook payload is not valid JSON." };
  }

  const eventType = String(parsed.event ?? "unknown").slice(0, 80);
  const payloadHash = sha256Hex(params.rawBody);
  const eventId = (params.eventIdHeader?.trim() || `${eventType}_${payloadHash.slice(0, 32)}`).slice(0, 120);

  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const refundEntity = parsed.payload?.refund?.entity;

  // Durable idempotency check with interruption recovery:
  // If a prior run crashed leaving FAILED or stale RECEIVED (>30s old), recover and reprocess.
  let receiptId: string;
  try {
    const created = await db.paymentWebhookEvent.create({
      data: {
        provider: "RAZORPAY",
        mode: params.mode,
        eventId,
        eventType,
        signatureVerified: true,
        processingStatus: "RECEIVED",
        payloadHash,
        orderReference: orderEntity?.receipt?.slice(0, 32) ?? null,
        gatewayOrderId: paymentEntity?.order_id ?? orderEntity?.id ?? null,
        gatewayPaymentId: paymentEntity?.id ?? refundEntity?.payment_id ?? null,
        gatewayRefundId: refundEntity?.id ?? null,
      },
      select: { id: true },
    });
    receiptId = created.id;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const existing = await db.paymentWebhookEvent.findUnique({
        where: { provider_eventId: { provider: "RAZORPAY", eventId } },
        select: { id: true, processingStatus: true, receivedAt: true },
      });
      const staleReceived =
        existing?.processingStatus === "RECEIVED" &&
        now.getTime() - existing.receivedAt.getTime() > 30_000;
      if (existing && (existing.processingStatus === "FAILED" || staleReceived)) {
        await db.paymentWebhookEvent.update({
          where: { id: existing.id },
          data: { processingStatus: "RECEIVED", errorMessage: null },
        });
        receiptId = existing.id;
      } else {
        return { ok: true, duplicate: true, outcome: "duplicate_event_ignored", eventId };
      }
    } else {
      throw err;
    }
  }

  const finalize = async (
    processingStatus: "PROCESSED" | "IGNORED" | "FAILED" | "EXCEPTION",
    outcomeCode: string,
    extra?: { orderReference?: string | null; errorMessage?: string | null },
  ) => {
    await db.paymentWebhookEvent.update({
      where: { id: receiptId },
      data: {
        processingStatus,
        outcomeCode,
        orderReference: extra?.orderReference ?? undefined,
        errorMessage: extra?.errorMessage?.slice(0, 400) ?? null,
        processedAt: now,
      },
    });
  };

  try {
    if (eventType === "payment.captured" || eventType === "order.paid") {
      const gwOrderId = paymentEntity?.order_id ?? orderEntity?.id;
      const gwPaymentId = paymentEntity?.id;
      const amountPaise = Number(paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount ?? -1);
      const currency = String(paymentEntity?.currency ?? orderEntity?.currency ?? "INR").toUpperCase();
      if (!gwOrderId || !gwPaymentId || amountPaise <= 0) {
        await finalize("IGNORED", "missing_payment_fields");
        return { ok: true, duplicate: false, outcome: "missing_payment_fields", eventId };
      }

      const attempt = await db.paymentAttempt.findUnique({
        where: { gatewayOrderId: gwOrderId },
        include: { order: { select: { id: true, orderReference: true } } },
      });
      if (!attempt) {
        await finalize("EXCEPTION", "payment_attempt_not_found");
        return { ok: true, duplicate: false, outcome: "payment_attempt_not_found", eventId };
      }

      const modeCheck = assertPaymentAttemptModeMatch(attempt.integrationMode, params.mode);
      if (!modeCheck.ok) {
        await finalize("EXCEPTION", modeCheck.code, {
          orderReference: attempt.order.orderReference,
          errorMessage: modeCheck.message,
        });
        return { ok: true, duplicate: false, outcome: modeCheck.code, eventId };
      }
      const keyErr = assertMerchantAccountMatch(attempt.providerKeyIdHint, creds.keyIdHint);
      if (keyErr) {
        await finalize("EXCEPTION", keyErr.code, {
          orderReference: attempt.order.orderReference,
          errorMessage: keyErr.message,
        });
        return { ok: true, duplicate: false, outcome: keyErr.code, eventId };
      }

      const res = await recordVerifiedOrderPayment(
        {
          orderId: attempt.order.id,
          paymentAttemptId: attempt.id,
          gatewayOrderId: gwOrderId,
          gatewayPaymentId: gwPaymentId,
          paidAmountInr: paiseToDecimal(amountPaise),
          currency,
        },
        db,
        now,
      );

      const isException =
        res.kind === "late_payment_expired_reservation" ||
        res.kind === "amount_mismatch" ||
        res.kind === "currency_mismatch";
      await finalize(isException ? "EXCEPTION" : "PROCESSED", res.kind, {
        orderReference: attempt.order.orderReference,
      });
      return { ok: true, duplicate: false, outcome: res.kind, eventId };
    }

    if (eventType === "payment.failed") {
      const gwOrderId = paymentEntity?.order_id;
      if (!gwOrderId) {
        await finalize("IGNORED", "missing_order_id");
        return { ok: true, duplicate: false, outcome: "missing_order_id", eventId };
      }
      const attempt = await db.paymentAttempt.findUnique({
        where: { gatewayOrderId: gwOrderId },
        include: { order: { select: { orderReference: true } } },
      });
      if (!attempt) {
        await finalize("IGNORED", "attempt_not_found");
        return { ok: true, duplicate: false, outcome: "attempt_not_found", eventId };
      }
      // Out-of-order safety: never downgrade a PAID attempt back to FAILED
      if (attempt.status === "PAID" || attempt.stockDeductedAt !== null) {
        await finalize("IGNORED", "out_of_order_after_paid", { orderReference: attempt.order.orderReference });
        return { ok: true, duplicate: false, outcome: "out_of_order_after_paid", eventId };
      }
      await db.paymentAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "FAILED",
          gatewayPaymentId: paymentEntity?.id ?? attempt.gatewayPaymentId,
          failureReason: (paymentEntity?.error_description ?? "Payment failed at Razorpay.").slice(0, 500),
        },
      });
      await finalize("PROCESSED", "payment_marked_failed", { orderReference: attempt.order.orderReference });
      return { ok: true, duplicate: false, outcome: "payment_marked_failed", eventId };
    }

    if (eventType === "refund.created" || eventType === "refund.processed" || eventType === "refund.failed") {
      const gwRefundId = refundEntity?.id;
      const refundRef = refundEntity?.receipt?.trim() || refundEntity?.notes?.refundReference?.trim();
      const refundRow = await db.orderRefund.findFirst({
        where: {
          OR: [
            ...(gwRefundId ? [{ providerRefundReference: gwRefundId }] : []),
            ...(refundRef ? [{ refundReference: refundRef }] : []),
          ],
        },
        include: {
          order: { select: { orderReference: true } },
          paymentAttempt: { select: { integrationMode: true } },
        },
      });
      if (!refundRow || !gwRefundId) {
        await finalize("IGNORED", "refund_not_matched");
        return { ok: true, duplicate: false, outcome: "refund_not_matched", eventId };
      }
      const modeCheck = assertPaymentAttemptModeMatch(refundRow.paymentAttempt?.integrationMode ?? null, params.mode);
      if (!modeCheck.ok) {
        await finalize("EXCEPTION", modeCheck.code, {
          orderReference: refundRow.order.orderReference,
          errorMessage: modeCheck.message,
        });
        return { ok: true, duplicate: false, outcome: modeCheck.code, eventId };
      }

      const outcome =
        eventType === "refund.processed"
          ? "COMPLETED"
          : eventType === "refund.failed"
            ? "FAILED"
            : "PROCESSING";
      const res = await recordVerifiedProviderRefundOutcome(
        {
          refundId: refundRow.id,
          outcome,
          providerRefundReference: gwRefundId,
          confirmedAmountInr: refundEntity?.amount ? paiseToDecimal(refundEntity.amount).toFixed(2) : undefined,
          failureReason: eventType === "refund.failed" ? "Razorpay reported refund failure." : null,
        },
        db,
        now,
      );
      if (!res.ok) {
        await finalize("IGNORED", res.code, {
          orderReference: refundRow.order.orderReference,
          errorMessage: res.message,
        });
        return { ok: true, duplicate: false, outcome: res.code, eventId };
      }
      await finalize("PROCESSED", res.idempotent ? "refund_already_processed" : `refund_${outcome.toLowerCase()}`, {
        orderReference: refundRow.order.orderReference,
      });
      return {
        ok: true,
        duplicate: false,
        outcome: res.idempotent ? "refund_already_processed" : `refund_${outcome.toLowerCase()}`,
        eventId,
      };
    }

    await finalize("IGNORED", "event_type_not_handled");
    return { ok: true, duplicate: false, outcome: "event_type_not_handled", eventId };
  } catch (err) {
    await finalize("FAILED", "processing_error", {
      errorMessage: err instanceof Error ? err.message : "Unhandled webhook processing error",
    });
    return { ok: false, status: 500, code: "WEBHOOK_PROCESSING_FAILED", message: "Webhook processing error." };
  }
}

/**
 * Executes an approved full or partial refund through Razorpay, strictly pinned
 * to the original PaymentAttempt's environment (`TEST` or `LIVE`), never silently
 * redirected after an admin switches modes or replaces accounts.
 */
export async function executeRazorpayRefund(
  refundId: string,
  actor: { admin: AdminProfileDto; correlationId?: string | null },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; providerRefundId: string; status: string } | ServiceError> {
  const refund = await db.orderRefund.findUnique({
    where: { id: refundId },
    include: {
      order: { select: { id: true, orderReference: true } },
      paymentAttempt: true,
    },
  });
  if (!refund) {
    return { ok: false, status: 404, code: "REFUND_NOT_FOUND", message: "Refund record not found." };
  }
  if (refund.status !== "APPROVED" && refund.status !== "AWAITING_INITIATION") {
    return {
      ok: false,
      status: 422,
      code: "REFUND_NOT_EXECUTABLE",
      message: `Refund cannot be executed in status ${refund.status}.`,
    };
  }
  const paymentAttempt = refund.paymentAttempt;
  if (!paymentAttempt?.gatewayPaymentId) {
    return {
      ok: false,
      status: 422,
      code: "MISSING_PROVIDER_PAYMENT_ID",
      message: "Original Razorpay payment ID is missing for this refund.",
    };
  }

  const runtime = await getRazorpayActiveMode(db);
  const pinnedMode = paymentAttempt.integrationMode ?? runtime.mode;
  const creds = await resolveRazorpayCredentials(pinnedMode, db);
  if (!creds.ok) {
    return { ok: false, status: 503, code: creds.code, message: creds.message };
  }
  const keyErr = assertMerchantAccountMatch(paymentAttempt.providerKeyIdHint, creds.keyIdHint);
  if (keyErr) return keyErr;

  const amountPaise = decimalToPaise(refund.approvedAmountInr ?? refund.requestedAmountInr);
  if (amountPaise <= 0) {
    return { ok: false, status: 422, code: "INVALID_REFUND_AMOUNT", message: "Approved refund amount must be positive." };
  }

  // Respect state machine & guard concurrent clicks: APPROVED -> AWAITING_INITIATION before calling Razorpay
  if (refund.status === "APPROVED") {
    const step = await approveOrDecideAdminRefund(
      refund.id,
      { action: "MARK_AWAITING_INITIATION", note: `Claimed for Razorpay ${pinnedMode} refund execution.` },
      actor,
      db,
      now,
    );
    if (!step.ok) return step;
  }

  // Persist a stable UUID idempotency key (36 chars: [A-Za-z0-9-]) on OrderRefund.idempotencyKey
  // so every retry after an ambiguous network failure reuses the exact same X-Refund-Idempotency key.
  let refundIdempotencyKey = refund.idempotencyKey?.trim() ?? "";
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(refundIdempotencyKey)) {
    const generated = randomUUID();
    await db.orderRefund.updateMany({
      where: { id: refund.id, idempotencyKey: null },
      data: { idempotencyKey: generated },
    });
    const refreshedKeyRow = await db.orderRefund.findUniqueOrThrow({
      where: { id: refund.id },
      select: { idempotencyKey: true },
    });
    refundIdempotencyKey = refreshedKeyRow.idempotencyKey?.trim() ?? "";
  }
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(refundIdempotencyKey)) {
    return {
      ok: false,
      status: 500,
      code: "INVALID_REFUND_IDEMPOTENCY_KEY",
      message: "Unable to establish a valid Razorpay X-Refund-Idempotency key.",
    };
  }

  // Deterministic request body required by Razorpay X-Refund-Idempotency contract:
  // retries with the same key must send an identical JSON payload (no dynamic timestamps).
  const requestBody = JSON.stringify({
    amount: amountPaise,
    speed: "normal",
    receipt: refund.refundReference,
    notes: {
      refundReference: refund.refundReference,
      orderReference: refund.order.orderReference,
      environment: pinnedMode,
    },
  });

  let providerRefundId: string;
  let immediateStatus: "PROCESSING" | "COMPLETED" = "PROCESSING";
  try {
    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentAttempt.gatewayPaymentId)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: razorpayAuthHeader(creds.keyId, creds.keySecret),
          "Content-Type": "application/json",
          "X-Refund-Idempotency": refundIdempotencyKey,
        },
        body: requestBody,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (res.status === 409) {
      return {
        ok: false,
        status: 409,
        code: "REFUND_IN_FLIGHT",
        message: "This refund request is already being processed by Razorpay. Wait briefly before retrying reconciliation.",
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        code: "PROVIDER_REFUND_FAILED",
        message: `Razorpay refund execution failed (HTTP ${res.status}).`,
      };
    }
    const payload = (await res.json()) as { id?: string; status?: string };
    if (!payload.id) {
      return {
        ok: false,
        status: 502,
        code: "PROVIDER_INVALID_RESPONSE",
        message: "Razorpay returned an unexpected refund response.",
      };
    }
    providerRefundId = payload.id;
    if (payload.status === "processed") immediateStatus = "COMPLETED";
  } catch {
    return {
      ok: false,
      status: 502,
      code: "PROVIDER_NETWORK_ERROR",
      message: "Network error communicating with Razorpay refund API. Safe to retry — persisted X-Refund-Idempotency key and payload will be reused.",
    };
  }

  // Always transition AWAITING_INITIATION -> PROCESSING first
  const procTransition = await recordVerifiedProviderRefundOutcome(
    {
      refundId: refund.id,
      outcome: "PROCESSING",
      providerRefundReference: providerRefundId,
    },
    db,
    now,
  );
  if (!procTransition.ok) return procTransition;

  if (immediateStatus === "COMPLETED") {
    const doneTransition = await recordVerifiedProviderRefundOutcome(
      {
        refundId: refund.id,
        outcome: "COMPLETED",
        providerRefundReference: providerRefundId,
        confirmedAmountInr: paiseToDecimal(amountPaise).toFixed(2),
      },
      db,
      now,
    );
    if (!doneTransition.ok) return doneTransition;
  }

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "RAZORPAY_REFUND_EXECUTED",
      targetType: "OrderRefund",
      targetRef: refund.refundReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: refund.order.orderReference,
        environment: pinnedMode,
        status: immediateStatus,
      },
    },
    db,
  );

  return { ok: true, providerRefundId, status: immediateStatus };
}

export async function getAdminPaymentsOverview(
  db: PrismaClient = getPrisma(),
): Promise<AdminPaymentsOverviewDto> {
  const runtime = await getRazorpayActiveMode(db);
  const [attempts, webhooks] = await Promise.all([
    db.paymentAttempt.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: {
        order: {
          select: {
            id: true,
            orderReference: true,
            customerName: true,
            isPreviewFixtureOrder: true,
          },
        },
      },
    }),
    db.paymentWebhookEvent.findMany({
      take: 100,
      orderBy: { receivedAt: "desc" },
    }),
  ]);

  return {
    integrationEnabled: runtime.isEnabled,
    activeMode: runtime.mode,
    transactions: attempts.map((a) => ({
      id: a.id,
      orderId: a.orderId,
      orderReference: a.order.orderReference,
      customerName: a.order.customerName,
      gateway: a.gateway,
      integrationMode: a.integrationMode,
      providerKeyIdHint: a.providerKeyIdHint,
      status: a.status,
      amountInr: a.amountInr.toFixed(2),
      currency: a.currency,
      gatewayOrderId: a.gatewayOrderId,
      gatewayPaymentId: a.gatewayPaymentId,
      failureReason: a.failureReason,
      stockDeductedAt: a.stockDeductedAt ? a.stockDeductedAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      isPreviewFixtureOrder: a.order.isPreviewFixtureOrder,
    })),
    webhooks: webhooks.map((w) => ({
      id: w.id,
      provider: w.provider,
      mode: w.mode,
      eventId: w.eventId,
      eventType: w.eventType,
      signatureVerified: w.signatureVerified,
      processingStatus: w.processingStatus,
      orderReference: w.orderReference,
      gatewayOrderId: w.gatewayOrderId,
      gatewayPaymentId: w.gatewayPaymentId,
      gatewayRefundId: w.gatewayRefundId,
      outcomeCode: w.outcomeCode,
      errorMessage: w.errorMessage,
      receivedAt: w.receivedAt.toISOString(),
      processedAt: w.processedAt ? w.processedAt.toISOString() : null,
    })),
    summary: {
      totalAttempts: attempts.length,
      paidCount: attempts.filter((a) => a.status === "PAID").length,
      failedCount: attempts.filter((a) => a.status === "FAILED").length,
      pendingCount: attempts.filter((a) => a.status === "PENDING" || a.status === "PROCESSING").length,
      webhookProcessedCount: webhooks.filter((w) => w.processingStatus === "PROCESSED").length,
      webhookExceptionCount: webhooks.filter((w) => w.processingStatus === "EXCEPTION" || w.processingStatus === "FAILED").length,
    },
  };
}
