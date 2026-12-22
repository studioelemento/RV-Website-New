import "server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { findOrderByReference } from "@/db/orders";
import { generateSessionToken, hashSessionToken } from "@/security/cart-session";
import { checkPersistentRateLimit } from "@/security/persistent-rate-limit";
import { enqueueBrandedNotification } from "@/services/notifications/delivery";
import { mapPublicOrderDetail } from "@/services/orders/orders";

export function getTrackingConfig() {
  return {
    otpValidityMinutes: Math.max(1, Number(process.env.TRACKING_OTP_VALIDITY_MINUTES || 10)),
    resendCooldownSeconds: Math.max(10, Number(process.env.TRACKING_OTP_COOLDOWN_SECONDS || 60)),
    maxAttempts: Math.max(1, Number(process.env.TRACKING_OTP_MAX_ATTEMPTS || 5)),
    linkValidityDays: Math.max(1, Number(process.env.TRACKING_LINK_VALIDITY_DAYS || 7)),
  };
}

function getOtpHmacKey(): string {
  return process.env.TRACKING_OTP_SECRET?.trim() || process.env.INTEGRATION_ENCRYPTION_KEY?.trim() || "rvb-dev-tracking-otp-key-only";
}

export function hashTrackingOtp(challengeKey: string, otpCode: string): string {
  return createHmac("sha256", getOtpHmacKey())
    .update(`${challengeKey}:${otpCode.trim()}`)
    .digest("hex");
}

function hashTrackingLinkToken(rawToken: string): string {
  return createHash("sha256").update(`track-link:${rawToken.trim()}`).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    return ba.length > 0 && ba.length === bb.length && timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export const GENERIC_OTP_SENT_MESSAGE =
  "If the order reference and email address match an eligible order, a 6-digit verification code has been sent.";

/**
 * Initiates a guest Email OTP tracking challenge with strict anti-enumeration,
 * persistent DB rate limiting, resend cooldown, superseded challenge invalidation,
 * and keyed HMAC-SHA256 OTP hashing.
 */
export async function requestOrderTrackingOtp(
  params: { orderReference: string; email: string; clientIp: string },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<
  | { ok: true; message: string; cooldownSeconds: number; devCapturedOtp?: string }
  | { ok: false; status: number; code: string; message: string }
> {
  const cfg = getTrackingConfig();
  const normRef = params.orderReference.trim().toUpperCase();
  const normEmail = params.email.trim().toLowerCase();

  // Persistent rate limits (IP + email/order combined)
  const ipLimit = await checkPersistentRateLimit(
    { namespace: "tracking_otp_ip", identifier: params.clientIp, limit: 20, windowSeconds: 900 },
    db,
    now,
  );
  if (!ipLimit.allowed) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: `Too many requests. Please try again in ${ipLimit.retryAfterSeconds} seconds.`,
    };
  }
  const targetLimit = await checkPersistentRateLimit(
    { namespace: "tracking_otp_target", identifier: `${normRef}:${normEmail}`, limit: 5, windowSeconds: 900 },
    db,
    now,
  );
  if (!targetLimit.allowed) {
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: `Too many verification requests. Please wait ${targetLimit.retryAfterSeconds} seconds.`,
    };
  }

  const order = await db.order.findUnique({
    where: { orderReference: normRef },
    select: { id: true, orderReference: true, customerEmail: true },
  });

  // Anti-enumeration: identical generic success response if order/email does not match
  if (!order || order.customerEmail.trim().toLowerCase() !== normEmail) {
    return { ok: true, message: GENERIC_OTP_SENT_MESSAGE, cooldownSeconds: cfg.resendCooldownSeconds };
  }

  // Resend cooldown check
  const recent = await db.orderTrackingOtpChallenge.findFirst({
    where: {
      orderId: order.id,
      emailNormalized: normEmail,
      createdAt: { gte: new Date(now.getTime() - cfg.resendCooldownSeconds * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    return { ok: true, message: GENERIC_OTP_SENT_MESSAGE, cooldownSeconds: cfg.resendCooldownSeconds };
  }

  // Invalidate any previously active OTPs for this order/email
  await db.orderTrackingOtpChallenge.updateMany({
    where: { orderId: order.id, emailNormalized: normEmail, consumedAt: null, invalidatedAt: null },
    data: { invalidatedAt: now },
  });

  const otpCode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const expiresAt = new Date(now.getTime() + cfg.otpValidityMinutes * 60_000);
  const otpHash = hashTrackingOtp(`${order.id}:${normEmail}`, otpCode);

  await db.orderTrackingOtpChallenge.create({
    data: {
      orderId: order.id,
      orderReference: order.orderReference,
      emailNormalized: normEmail,
      otpHash,
      attempts: 0,
      maxAttempts: cfg.maxAttempts,
      expiresAt,
    },
  });

  await enqueueBrandedNotification(
    {
      eventKey: `tracking-otp:${order.id}:${now.getTime()}:${randomBytes(3).toString("hex")}`,
      eventType: "ORDER_TRACKING_OTP",
      templateKey: "ORDER_TRACKING_OTP",
      orderId: order.id,
      referenceCode: order.orderReference,
      targetEmail: order.customerEmail,
      isSensitive: true,
      variables: {
        orderReference: order.orderReference,
        otpCode,
        expiryMinutes: cfg.otpValidityMinutes,
      },
    },
    db,
  );

  return {
    ok: true,
    message: GENERIC_OTP_SENT_MESSAGE,
    cooldownSeconds: cfg.resendCooldownSeconds,
    // Strictly never exposed in production!
    ...(process.env.NODE_ENV !== "production" && process.env.ALLOW_DEV_OTP_ECHO === "true" ? { devCapturedOtp: otpCode } : {}),
  };
}

/**
 * Verifies a 6-digit OTP atomically (single-use, max 5 attempts, expires after 10 min)
 * and rotates/issues a restricted `rvb_order_session` token bound strictly to that order.
 */
export async function verifyOrderTrackingOtp(
  params: { orderReference: string; email: string; otpCode: string; clientIp: string },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<
  | { ok: true; issuedOrderToken: string; order: ReturnType<typeof mapPublicOrderDetail> }
  | { ok: false; status: number; code: string; message: string }
> {
  const normRef = params.orderReference.trim().toUpperCase();
  const normEmail = params.email.trim().toLowerCase();
  const code = params.otpCode.trim();

  const rl = await checkPersistentRateLimit(
    { namespace: "tracking_verify_ip", identifier: params.clientIp, limit: 30, windowSeconds: 900 },
    db,
    now,
  );
  if (!rl.allowed) {
    return { ok: false, status: 429, code: "RATE_LIMITED", message: "Too many verification attempts. Please try again later." };
  }
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, code: "INVALID_OTP", message: "Verification code is invalid or expired." };
  }

  const challenge = await db.orderTrackingOtpChallenge.findFirst({
    where: {
      orderReference: normRef,
      emailNormalized: normEmail,
      consumedAt: null,
      invalidatedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!challenge || challenge.expiresAt <= now) {
    return { ok: false, status: 400, code: "INVALID_OTP", message: "Verification code is invalid or expired." };
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    await db.orderTrackingOtpChallenge.update({
      where: { id: challenge.id },
      data: { invalidatedAt: now },
    });
    return { ok: false, status: 400, code: "OTP_ATTEMPTS_EXCEEDED", message: "Maximum verification attempts reached. Request a new code." };
  }

  const expectedHash = hashTrackingOtp(`${challenge.orderId}:${normEmail}`, code);
  if (!safeEqualHex(expectedHash, challenge.otpHash)) {
    await db.orderTrackingOtpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, status: 400, code: "INVALID_OTP", message: "Verification code is invalid or expired." };
  }

  // Atomic single-use claim
  const claimed = await db.orderTrackingOtpChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null, invalidatedAt: null },
    data: { consumedAt: now },
  });
  if (claimed.count === 0) {
    return { ok: false, status: 400, code: "INVALID_OTP", message: "Verification code has already been used." };
  }

  const issuedOrderToken = generateSessionToken();
  await db.order.update({
    where: { id: challenge.orderId },
    data: { guestAccessTokenHash: hashSessionToken(issuedOrderToken) },
  });
  const loaded = await findOrderByReference(normRef, db);
  if (!loaded) {
    return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
  }

  return { ok: true, issuedOrderToken, order: mapPublicOrderDetail(loaded) };
}

/**
 * Generates a cryptographically random expiring tracking link token (stored hashed only).
 */
export async function issueOrderTrackingAccessLink(
  orderId: string,
  orderReference: string,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ rawToken: string; trackingUrl: string; expiresAt: Date }> {
  const cfg = getTrackingConfig();
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + cfg.linkValidityDays * 24 * 60 * 60_000);
  await db.orderTrackingAccessLink.create({
    data: {
      orderId,
      orderReference,
      tokenHash: hashTrackingLinkToken(rawToken),
      expiresAt,
    },
  });
  const siteBase = (process.env.WEBSITE_URL?.trim() || "http://127.0.0.1:3000").replace(/\/+$/, "");
  return {
    rawToken,
    trackingUrl: `${siteBase}/track-order?token=${encodeURIComponent(rawToken)}`,
    expiresAt,
  };
}

/**
 * Scanner-safe POST token exchange: automated GET link scanners never consume tokens.
 * Calling POST exchanges a valid, unrevoked, unexpired token for an `HttpOnly` order session.
 */
export async function exchangeOrderTrackingAccessLink(
  rawToken: string,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<
  | { ok: true; issuedOrderToken: string; orderReference: string; order: ReturnType<typeof mapPublicOrderDetail> }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!rawToken || rawToken.trim().length < 20) {
    return { ok: false, status: 400, code: "INVALID_TRACKING_LINK", message: "This tracking link is invalid or expired." };
  }
  const tokenHash = hashTrackingLinkToken(rawToken);
  const link = await db.orderTrackingAccessLink.findUnique({ where: { tokenHash } });
  if (!link || link.revokedAt || link.expiresAt <= now) {
    return { ok: false, status: 400, code: "INVALID_TRACKING_LINK", message: "This tracking link is invalid, revoked, or expired." };
  }

  await db.orderTrackingAccessLink.update({
    where: { id: link.id },
    data: { lastExchangedAt: now, exchangeCount: { increment: 1 } },
  });

  const issuedOrderToken = generateSessionToken();
  await db.order.update({
    where: { id: link.orderId },
    data: { guestAccessTokenHash: hashSessionToken(issuedOrderToken) },
  });
  const loaded = await findOrderByReference(link.orderReference, db);
  if (!loaded) {
    return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
  }

  return { ok: true, issuedOrderToken, orderReference: link.orderReference, order: mapPublicOrderDetail(loaded) };
}

export async function cleanupExpiredTrackingTokens(
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ deletedOtps: number; deletedLinks: number }> {
  const [otps, links] = await Promise.all([
    db.orderTrackingOtpChallenge.deleteMany({
      where: {
        OR: [{ expiresAt: { lte: now } }, { consumedAt: { not: null } }, { invalidatedAt: { not: null } }],
      },
    }),
    db.orderTrackingAccessLink.deleteMany({
      where: {
        OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }],
      },
    }),
  ]);
  return { deletedOtps: otps.count, deletedLinks: links.count };
}
