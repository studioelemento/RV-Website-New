import "server-only";
import { randomUUID } from "node:crypto";
import { maxAdminBodyBytes, normalizeAdminEmail } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import { mobilePermissionFor, mobileReadPermissions, normalizeMobilePushToken, type MobileSection } from "@shared/mobile-admin";
import type { AdminReviewModerationAction } from "@shared/admin-reviews";
import type { OrderLifecycleAction } from "@shared/admin-orders";
import { getPrisma } from "@/db/client";
import { failure, success } from "@/http/responses";
import { hashAdminToken } from "@/security/admin-crypto";
import { checkAdminRateLimit } from "@/security/admin-rate-limit";
import { loginAdminWithPassword, verifyMfaChallenge, validateAdminSession, logoutAdminSession } from "@/services/admin/auth";
import { listAdminOrders, getAdminOrderDetail, transitionAdminOrderStatus, recordOrderShipment, addOrderInternalNote, reviewAdminCancellationRequest } from "@/services/admin/orders";
import { listAdminReviews, getAdminReviewDetail, moderateAdminReview, saveOfficialReviewReply } from "@/services/admin/reviews";
import { listAdminProducts, getAdminProductDetail } from "@/services/admin/catalogue-products";
import { listAdminInventory, adjustVariantInventory } from "@/services/admin/catalogue-inventory";
import { listAdminEnquiries, updateAdminEnquiry, addAdminEnquiryNote } from "@/services/admin/enquiries";
import { enqueueBrandedNotification } from "@/services/notifications/delivery";
import { recordAdminAuditEvent } from "@/services/admin/audit";

const text = (value: unknown, max = 4000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const serviceResult = (result: { ok: boolean; status?: number; code?: string; message?: string }) => result.ok ? success(result) : failure(result.status ?? 422, result.code ?? "INVALID_INPUT", result.message ?? "Unable to save this change.");
const bearer = (request: Request) => /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";

export async function handleMobileRequest(request: Request, parts: string[]) {
  if (process.env.NODE_ENV !== "development" && process.env.ENABLE_MOBILE_ADMIN !== "true") return failure(404, "NOT_FOUND", "Not found.");
  // This bearer API is for native clients; desktop CSRF/origin rules stay intact.
  if (request.headers.has("origin")) return failure(403, "NATIVE_CLIENT_REQUIRED", "Use the mobile application.");
  try {
    const db = getPrisma();
    const now = new Date();
    const [section, id, action] = parts;
    const correlationId = randomUUID();
    let body: Record<string, unknown> = {};
    if (request.method === "POST") {
      const parsed = await readBoundedJson(request, maxAdminBodyBytes);
      if (!parsed.ok) return failure(parsed.status, parsed.code, parsed.message);
      if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) return failure(422, "INVALID_BODY", "Provide a JSON object.");
      body = parsed.data as Record<string, unknown>;
    }
    if (request.method === "POST" && parts.length === 1 && ["login", "verify"].includes(section)) {
      const identifier = section === "login" ? normalizeAdminEmail(text(body.email, 254)) : text(body.challengeToken, 128);
      const limit = await checkAdminRateLimit(`mobile_${section}`, identifier, 10, 10 * 60_000);
      const globalLimit = await checkAdminRateLimit("mobile_auth_global", "all", 120, 60_000);
      if (!limit.allowed || !globalLimit.allowed) return failure(429, "RATE_LIMITED", "Too many sign-in attempts. Try again later.");
      if (section === "login") {
        if (!identifier.includes("@") || typeof body.password !== "string" || body.password.length > 128) return failure(422, "INVALID_LOGIN", "Enter your administrator email and password.");
        const result = await loginAdminWithPassword(identifier, body.password, correlationId, db, now, "Android app", "MOBILE");
        return result.ok ? success(result) : failure(401, result.code, result.message);
      }
      if (!/^[A-Za-z0-9_-]{32,128}$/.test(identifier)) return failure(422, "INVALID_CHALLENGE", "Sign in again.");
      const result = await verifyMfaChallenge(identifier, text(body.code, 80), body.useRecoveryCode === true, "Android app", correlationId, db, now, "MOBILE");
      return result.ok ? success({ ...result, step: "AUTHENTICATED" }) : failure(401, result.code, result.message);
    }
    const required = mobilePermissionFor(request.method, parts);
    if (!required) return failure(404, "MOBILE_ACTION_UNAVAILABLE", "This action is available in the desktop dashboard only.");
    const token = bearer(request);
    // Possession of an expired mobile token may still revoke its own subscription.
    if (section === "logout" && parts.length === 1 && ["POST", "DELETE"].includes(request.method)) {
      const session = token ? await db.adminSession.findUnique({ where: { tokenHash: hashAdminToken(token) } }) : null;
      if (!session || session.channel !== "MOBILE") return failure(401, "SESSION_EXPIRED", "Sign in to continue.");
      await logoutAdminSession(token, correlationId);
      await db.adminPushDevice.updateMany({ where: { sessionId: session.id }, data: { enabled: false } });
      return success({ loggedOut: true });
    }
    const state = token ? await validateAdminSession(token, db, now, "MOBILE") : null;
    if (!state) return failure(401, "SESSION_EXPIRED", "Sign in to continue.");
    const permissions = state.admin.permissions;
    if (required !== "authenticated" && !permissions.includes(required)) return failure(403, "FORBIDDEN", "Your account does not have permission for this action.");
    const readPermission = mobileReadPermissions[section as MobileSection];
    if (readPermission && !permissions.includes(readPermission)) return failure(403, "FORBIDDEN", "Your account cannot access this section.");
    const actor = { admin: state.admin, correlationId };
    const canViewPii = permissions.includes("orders.customer_pii");
    const sp = new URL(request.url).searchParams;
    const page = Math.max(1, Math.min(100000, Number.parseInt(sp.get("page") ?? "1", 10) || 1));
    const filters = { search: text(sp.get("search"), 100), page, limit: 20 };
    if (request.method === "GET") {
      if (section === "session") return success(state);
      if (section === "activity") {
        const kinds = Object.entries(mobileReadPermissions).filter(([, permission]) => permissions.includes(permission)).map(([kind]) => kind);
        const items = await db.adminMobileEvent.findMany({ where: { kind: { in: kinds }, createdAt: { gte: new Date(now.getTime() - 30 * 86400000) } }, select: { id: true, kind: true, recordId: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 });
        return success({ items });
      }
      if (section === "orders") return success(id ? await getAdminOrderDetail(id, canViewPii) : await listAdminOrders({ ...filters, orderStatus: sp.get("status") ?? undefined }, canViewPii));
      if (section === "products") {
        if (!id) return success(await listAdminProducts(filters));
        const product = await getAdminProductDetail(id);
        if (!product) return failure(404, "NOT_FOUND", "Product not found.");
        const inventory = await listAdminInventory({ productId: id, limit: 50, page });
        return success({ product, inventory });
      }
      if (section === "reviews") return success(id ? await getAdminReviewDetail(id, permissions.includes("reviews.moderate")) : await listAdminReviews({ ...filters, status: sp.get("status") ?? undefined }));
      if (section === "enquiries") {
        const items = await listAdminEnquiries({ ...(id ? { id } : { search: filters.search, status: sp.get("status") ?? undefined }) });
        return success(id ? items[0] ?? null : { items });
      }
    }
    if (section === "devices") {
      if (request.method === "DELETE") {
        await db.adminPushDevice.updateMany({ where: { sessionId: state.session.id, adminUserId: state.admin.id }, data: { enabled: false } });
      } else {
        const pushToken = normalizeMobilePushToken(body.provider, body.pushToken);
        if (!pushToken) return failure(422, "INVALID_DEVICE", "Invalid push registration.");
        if (body.provider === "FCM" && (process.env.ENABLE_ADMIN_FCM_PUSH !== "true" || !process.env.ADMIN_FCM_PROJECT_ID || !process.env.ADMIN_FCM_SERVICE_ACCOUNT_FILE)) return failure(503, "FCM_NOT_CONFIGURED", "Android push delivery is not configured on the server yet.");
        await db.adminPushDevice.upsert({ where: { pushToken }, create: { pushToken, sessionId: state.session.id, adminUserId: state.admin.id }, update: { sessionId: state.session.id, adminUserId: state.admin.id, enabled: true } });
      }
      return success({ registered: request.method !== "DELETE" });
    }
    const limit = await checkAdminRateLimit("mobile_write", state.admin.id, 60, 60_000);
    if (!limit.allowed) return failure(429, "RATE_LIMITED", "Too many updates. Please wait a moment.");
    if (section === "products" && action === "stock") {
      if (!permissions.includes("inventory.read")) return failure(403, "FORBIDDEN", "Inventory access required.");
      if (typeof body.quantity !== "number" || !Number.isSafeInteger(body.quantity) || body.quantity < 0 || body.quantity > 2147483647 || typeof body.expectedUpdatedAt !== "string") return failure(422, "INVALID_STOCK", "Provide a whole stock quantity and reload the latest stock record.");
      const variant = await db.productVariant.findFirst({ where: { id: text(body.variantId, 30), productId: id } });
      if (!variant || !variant.manageStock) return failure(422, "STOCK_NOT_CONFIGURED", "Configure stock management in the desktop dashboard first.");
      return serviceResult(await adjustVariantInventory({ variantId: variant.id, mode: "SET_COUNT", quantity: body.quantity, reason: "RECOUNT", notes: text(body.notes, 500) || "Physical stock count updated in Android app", expectedUpdatedAt: body.expectedUpdatedAt }, { adminUserId: state.admin.id, actorEmail: state.admin.email, correlationId }));
    }
    if (section === "orders") {
      if (action === "cancellation") {
        if (!["UNDER_REVIEW", "APPROVE", "REJECT"].includes(String(body.decision))) return failure(422, "INVALID_DECISION", "Choose a cancellation decision.");
        const cancellation = await db.cancellationRequest.findFirst({ where: { id: text(body.requestId, 30), orderId: id } });
        if (!cancellation) return failure(404, "NOT_FOUND", "Cancellation request not found for this order.");
        return serviceResult(await reviewAdminCancellationRequest(cancellation.id, { decision: body.decision as "UNDER_REVIEW" | "APPROVE" | "REJECT", note: text(body.note, 1000), restorePhysicalStock: body.restorePhysicalStock === true }, actor));
      }
      if (action === "status") {
        if (!["BEGIN_PROCESSING", "MARK_PACKED", "MARK_SHIPPED", "CONFIRM_DELIVERY"].includes(String(body.action)) || typeof body.expectedUpdatedAt !== "string") return failure(422, "INVALID_ACTION", "Choose an available action and reload the latest order.");
        return serviceResult(await transitionAdminOrderStatus(id, { action: body.action as OrderLifecycleAction, expectedUpdatedAt: body.expectedUpdatedAt, note: text(body.note, 1000) }, actor));
      }
      if (action === "shipment") return serviceResult(await recordOrderShipment(id, { courierName: text(body.courierName, 120), trackingNumber: text(body.trackingNumber, 120), trackingUrl: text(body.trackingUrl, 500), dispatchDate: text(body.dispatchDate, 40) || null, notes: text(body.notes, 1000) }, actor));
      if (action === "note") return serviceResult(await addOrderInternalNote(id, text(body.content, 2000), actor));
    }
    if (section === "reviews") {
      if (action === "moderate") {
        if (!["APPROVE", "REJECT", "HIDE", "RESTORE", "SPAM", "RETURN_TO_PENDING"].includes(String(body.action))) return failure(422, "INVALID_ACTION", "Choose a review moderation action.");
        return serviceResult(await moderateAdminReview(id, { action: body.action as AdminReviewModerationAction, reason: text(body.reason, 1000) }, actor));
      }
      if (action === "reply") return serviceResult(await saveOfficialReviewReply(id, { body: text(body.message, 4000), publish: true }, actor));
    }
    if (section === "enquiries") {
      if (action === "status") return serviceResult(await updateAdminEnquiry(id, { status: text(body.status, 40) }, actor));
      if (action === "note") return serviceResult(await addAdminEnquiryNote(id, text(body.content, 1000), actor));
      if (action === "reply") {
        const message = text(body.message, 4000);
        const requestId = text(body.requestId, 40);
        if (message.length < 2 || !/^[a-zA-Z0-9_-]{8,40}$/.test(requestId)) return failure(422, "INVALID_REPLY", "Enter a reply and a valid request identifier.");
        const result = await db.$transaction(async (tx) => {
          const enquiry = await tx.enquiry.findUnique({ where: { id } });
          if (!enquiry || enquiry.anonymizedAt) return false;
          await tx.enquiry.update({ where: { id }, data: { updatedAt: now } });
          const eventKey = `mobile-enquiry-reply:${id}:${requestId}`;
          if (await tx.notificationEvent.findUnique({ where: { eventKey } })) return true;
          const queued = await enqueueBrandedNotification({ eventKey, eventType: "ENQUIRY_REPLY", templateKey: "ENQUIRY_REPLY", targetEmail: enquiry.email, isSensitive: true, variables: { reference: enquiry.reference, message } }, tx);
          if (!queued.created) throw new Error("Reply queue unavailable");
          await tx.enquiryNote.create({ data: { enquiryId: id, content: `Email reply queued from mobile: ${message}`.slice(0, 1000) } });
          await recordAdminAuditEvent({ adminUserId: state.admin.id, actorEmail: state.admin.email, eventType: "ENQUIRY_REPLY_QUEUED", targetType: "Enquiry", targetRef: enquiry.reference, outcome: "SUCCESS", correlationId }, tx);
          return true;
        });
        return result ? success({ queued: true }) : failure(404, "NOT_FOUND", "Enquiry unavailable.");
      }
    }
    return failure(404, "NOT_FOUND", "Not found.");
  } catch {
    return failure(503, "MOBILE_SERVICE_UNAVAILABLE", "Unable to complete this request. Please refresh and try again.");
  }
}
