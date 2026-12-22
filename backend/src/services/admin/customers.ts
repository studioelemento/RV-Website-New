import "server-only";
import {
  normalizeGuestCustomerEmail,
  normalizeGuestCustomerPhone,
  type CustomerAddressDto,
  type CustomerConsentRecordDto,
  type CustomerListItemDto,
  type CustomerListResponseDto,
  type CustomerProfileDetailDto,
} from "@shared/admin-phase9b";
import type { AdminProfileDto } from "@shared/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { computeOrderRefundAccounting } from "@/services/admin/order-refunds";
import { paiseToDecimal } from "@/services/commercial/tax";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

const PAID_FAMILY = new Set(["PAID", "PARTIALLY_REFUNDED", "REFUNDED"]);

export function encodeCustomerKey(identityKey: string): string {
  return Buffer.from(identityKey, "utf8").toString("base64url");
}

export function decodeCustomerKey(encoded: string): string | null {
  try {
    const raw = Buffer.from(encoded, "base64url").toString("utf8").trim().toLowerCase();
    if (!raw || raw.length > 254 || !raw.includes("@")) return null;
    return raw;
  } catch {
    return null;
  }
}

function paiseStr(paise: number): string {
  return paiseToDecimal(paise).toFixed(2);
}

function deriveConsentStatus(
  records: readonly { consented: boolean; withdrawnAt: Date | null; createdAt: Date }[],
): "CONSENTED" | "WITHDRAWN" | "NO_CONSENT" | "NOT_RECORDED" {
  if (records.length === 0) return "NOT_RECORDED";
  const sorted = [...records].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const latest = sorted[0];
  if (latest.consented && latest.withdrawnAt) return "WITHDRAWN";
  if (latest.consented) return "CONSENTED";
  // Check if a previous record consented then got withdrawn
  if (sorted.some((r) => r.withdrawnAt)) return "WITHDRAWN";
  return "NO_CONSENT";
}

function maskEmail(email: string): string {
  const [local, dom] = email.split("@");
  if (!dom) return "***";
  return `${(local ?? "").slice(0, 1)}***@${dom}`;
}

function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length <= 4) return "****";
  return `••••••${d.slice(-4)}`;
}

export async function listAdminCustomers(
  params: {
    search?: string;
    activity?: "ALL" | "PURCHASING" | "UNPAID_ONLY" | "RETURNING";
    consent?: "ALL" | "CONSENTED" | "WITHDRAWN" | "NO_CONSENT" | "NOT_RECORDED";
    fromDate?: string;
    toDate?: string;
    sort?: "recent" | "spending" | "orders" | "name";
    page?: number;
    limit?: number;
    fixturePreview?: boolean;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<CustomerListResponseDto> {
  const canViewPii = actor.admin.permissions.includes("customers.pii");
  const fixtureMode = process.env.NODE_ENV !== "production" && Boolean(params.fixturePreview);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));

  const dateFilter: { gte?: Date; lte?: Date } = {};
  if (params.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(params.fromDate)) {
    dateFilter.gte = new Date(`${params.fromDate}T00:00:00.000+05:30`);
  }
  if (params.toDate && /^\d{4}-\d{2}-\d{2}$/.test(params.toDate)) {
    dateFilter.lte = new Date(`${params.toDate}T23:59:59.999+05:30`);
  }

  const orders = await db.order.findMany({
    where: {
      isPreviewFixtureOrder: fixtureMode,
      ...(Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {}),
    },
    include: {
      refunds: {
        select: {
          status: true,
          requestedAmountInr: true,
          approvedAmountInr: true,
          confirmedRefundedAmountInr: true,
        },
      },
      marketingConsent: {
        select: { consented: true, withdrawnAt: true, createdAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const emails = new Set<string>();
  for (const o of orders) {
    emails.add(normalizeGuestCustomerEmail(o.customerEmail));
  }

  const [consentRows, profileNotes] = await Promise.all([
    emails.size > 0
      ? db.marketingConsentRecord.findMany({
          where: { email: { in: Array.from(emails) } },
          select: { email: true, consented: true, withdrawnAt: true, createdAt: true },
        })
      : Promise.resolve([]),
    emails.size > 0
      ? db.customerProfileNote.findMany({ where: { identityKey: { in: Array.from(emails) } } })
      : Promise.resolve([]),
  ]);

  const consentsByEmail = new Map<string, { consented: boolean; withdrawnAt: Date | null; createdAt: Date }[]>();
  for (const c of consentRows) {
    const key = normalizeGuestCustomerEmail(c.email);
    const arr = consentsByEmail.get(key) ?? [];
    arr.push(c);
    consentsByEmail.set(key, arr);
  }
  const noteByEmail = new Map(profileNotes.map((n) => [n.identityKey, n]));

  // Detect shared phones across distinct emails (flag ONLY, NEVER auto-merge!)
  const emailsByPhone = new Map<string, Set<string>>();
  for (const o of orders) {
    const ph = normalizeGuestCustomerPhone(o.customerMobile);
    const em = normalizeGuestCustomerEmail(o.customerEmail);
    if (!ph) continue;
    const set = emailsByPhone.get(ph) ?? new Set<string>();
    set.add(em);
    emailsByPhone.set(ph, set);
  }

  type Group = {
    identityKey: string;
    latestName: string;
    latestMobile: string;
    totalOrders: number;
    verifiedPurchaseCount: number;
    unpaidOrderCount: number;
    grossPaidPaise: number;
    confirmedRefundsPaise: number;
    hasUnknownLegacyPartialRefund: boolean;
    firstPurchaseAt: Date | null;
    lastPurchaseAt: Date | null;
    lastOrderAt: Date;
    phones: Set<string>;
  };

  const groups = new Map<string, Group>();
  for (const o of orders) {
    const key = normalizeGuestCustomerEmail(o.customerEmail);
    const normPhone = normalizeGuestCustomerPhone(o.customerMobile);
    let g = groups.get(key);
    if (!g) {
      g = {
        identityKey: key,
        latestName: o.customerName,
        latestMobile: o.customerMobile,
        totalOrders: 0,
        verifiedPurchaseCount: 0,
        unpaidOrderCount: 0,
        grossPaidPaise: 0,
        confirmedRefundsPaise: 0,
        hasUnknownLegacyPartialRefund: false,
        firstPurchaseAt: null,
        lastPurchaseAt: null,
        lastOrderAt: o.createdAt,
        phones: new Set<string>(),
      };
      groups.set(key, g);
    }
    g.totalOrders += 1;
    if (normPhone) g.phones.add(normPhone);
    if (o.createdAt > g.lastOrderAt) {
      g.lastOrderAt = o.createdAt;
      g.latestName = o.customerName;
      g.latestMobile = o.customerMobile;
    }

    if (PAID_FAMILY.has(o.paymentStatus)) {
      g.verifiedPurchaseCount += 1;
      const paidTs = o.paidAt ?? o.confirmedAt ?? o.createdAt;
      if (!g.firstPurchaseAt || paidTs < g.firstPurchaseAt) g.firstPurchaseAt = paidTs;
      if (!g.lastPurchaseAt || paidTs > g.lastPurchaseAt) g.lastPurchaseAt = paidTs;
      const acct = computeOrderRefundAccounting({
        finalPayableAmountInr: o.finalPayableAmountInr,
        paymentStatus: o.paymentStatus,
        refunds: o.refunds,
      });
      g.grossPaidPaise += acct.payablePaise;
      g.confirmedRefundsPaise += acct.confirmedRefundedPaise;
      if (acct.hasUnknownLegacyPartialRefund) g.hasUnknownLegacyPartialRefund = true;
    } else {
      g.unpaidOrderCount += 1;
    }
  }

  let items: CustomerListItemDto[] = Array.from(groups.values()).map((g) => {
    const note = noteByEmail.get(g.identityKey);
    const consentStatus = deriveConsentStatus(consentsByEmail.get(g.identityKey) ?? []);
    const netCalculable = !g.hasUnknownLegacyPartialRefund;
    const netPaise = Math.max(0, g.grossPaidPaise - g.confirmedRefundsPaise);
    const hasDuplicatePhone = Array.from(g.phones).some((ph) => (emailsByPhone.get(ph)?.size ?? 0) > 1);
    const resolvedName = note?.displayNameOverride?.trim() || g.latestName;
    const resolvedMobile = note?.phoneOverride?.trim() || g.latestMobile;

    return {
      identityKey: canViewPii ? g.identityKey : encodeCustomerKey(g.identityKey).slice(0, 12),
      customerKeyEncoded: encodeCustomerKey(g.identityKey),
      displayName: resolvedName,
      email: canViewPii ? g.identityKey : maskEmail(g.identityKey),
      mobile: canViewPii ? resolvedMobile : maskPhone(resolvedMobile),
      customerType: g.verifiedPurchaseCount > 0 ? "PURCHASING" : "UNPAID_ONLY",
      totalOrders: g.totalOrders,
      verifiedPurchaseCount: g.verifiedPurchaseCount,
      unpaidOrderCount: g.unpaidOrderCount,
      grossPaidInr: paiseStr(g.grossPaidPaise),
      confirmedRefundsInr: paiseStr(g.confirmedRefundsPaise),
      netSpendingInr: netCalculable ? paiseStr(netPaise) : null,
      netSpendingCalculable: netCalculable,
      firstPurchaseAt: g.firstPurchaseAt ? g.firstPurchaseAt.toISOString() : null,
      lastPurchaseAt: g.lastPurchaseAt ? g.lastPurchaseAt.toISOString() : null,
      lastOrderAt: g.lastOrderAt.toISOString(),
      marketingConsentStatus: consentStatus,
      hasPotentialDuplicatePhone: hasDuplicatePhone,
      piiRedacted: !canViewPii,
    };
  });

  const summary = {
    totalContacts: items.length,
    purchasingCustomers: items.filter((i) => i.customerType === "PURCHASING").length,
    unpaidOnlyContacts: items.filter((i) => i.customerType === "UNPAID_ONLY").length,
    consentedContacts: items.filter((i) => i.marketingConsentStatus === "CONSENTED").length,
    returningCustomers: items.filter((i) => i.verifiedPurchaseCount >= 2).length,
  };

  // Filters
  const q = params.search?.trim().toLowerCase() ?? "";
  if (q) {
    items = items.filter((i) => {
      if (i.displayName.toLowerCase().includes(q)) return true;
      if (canViewPii && i.email && i.email.toLowerCase().includes(q)) return true;
      if (canViewPii && i.mobile && i.mobile.toLowerCase().replace(/\s+/g, "").includes(q.replace(/\s+/g, ""))) return true;
      return false;
    });
  }
  if (params.activity === "PURCHASING") items = items.filter((i) => i.customerType === "PURCHASING");
  else if (params.activity === "UNPAID_ONLY") items = items.filter((i) => i.customerType === "UNPAID_ONLY");
  else if (params.activity === "RETURNING") items = items.filter((i) => i.verifiedPurchaseCount >= 2);

  if (params.consent && params.consent !== "ALL") {
    items = items.filter((i) => i.marketingConsentStatus === params.consent);
  }

  // Sort
  const sort = params.sort ?? "recent";
  items.sort((a, b) => {
    if (sort === "spending") return Number(b.netSpendingInr ?? -1) - Number(a.netSpendingInr ?? -1);
    if (sort === "orders") return b.verifiedPurchaseCount - a.verifiedPurchaseCount || b.totalOrders - a.totalOrders;
    if (sort === "name") return a.displayName.localeCompare(b.displayName);
    return new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime();
  });

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paged = items.slice((page - 1) * limit, page * limit);

  return {
    summary,
    items: paged,
    total,
    page,
    limit,
    totalPages,
    fixtureMode,
    canViewPii,
  };
}

export async function getAdminCustomerProfile(
  customerKeyEncoded: string,
  fixturePreview: boolean,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; customer: CustomerProfileDetailDto } | ServiceError> {
  const identityKey = decodeCustomerKey(customerKeyEncoded);
  if (!identityKey) {
    return { ok: false, status: 404, code: "CUSTOMER_NOT_FOUND", message: "Invalid customer identifier." };
  }

  const canViewPii = actor.admin.permissions.includes("customers.pii");
  const fixtureMode = process.env.NODE_ENV !== "production" && fixturePreview;

  const orders = await db.order.findMany({
    where: {
      isPreviewFixtureOrder: fixtureMode,
      customerEmail: identityKey,
    },
    include: {
      items: { select: { quantity: true } },
      addresses: true,
      cancellationRequests: { orderBy: { requestedAt: "desc" } },
      returnCases: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { requestedAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  if (orders.length === 0) {
    return { ok: false, status: 404, code: "CUSTOMER_NOT_FOUND", message: "Customer profile not found." };
  }

  const [consents, note, sharedPhoneCount] = await Promise.all([
    db.marketingConsentRecord.findMany({
      where: { email: identityKey },
      include: { order: { select: { orderReference: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.customerProfileNote.findUnique({ where: { identityKey } }),
    db.order.findMany({
      where: {
        isPreviewFixtureOrder: fixtureMode,
        customerMobile: { in: Array.from(new Set(orders.map((o) => o.customerMobile))) },
        NOT: { customerEmail: identityKey },
      },
      select: { customerEmail: true },
      take: 1,
    }),
  ]);

  let verifiedPurchaseCount = 0;
  let unpaidOrderCount = 0;
  let grossPaidPaise = 0;
  let confirmedRefundsPaise = 0;
  let hasUnknownLegacyPartialRefund = false;
  let firstPurchaseAt: Date | null = null;
  let lastPurchaseAt: Date | null = null;

  const addressSeen = new Map<string, CustomerAddressDto>();
  const cancellations: CustomerProfileDetailDto["cancellations"] = [];
  const returns: CustomerProfileDetailDto["returns"] = [];
  const refunds: CustomerProfileDetailDto["refunds"] = [];
  const activity: CustomerProfileDetailDto["activity"] = [];

  for (const o of orders) {
    const acct = computeOrderRefundAccounting({
      finalPayableAmountInr: o.finalPayableAmountInr,
      paymentStatus: o.paymentStatus,
      refunds: o.refunds,
    });
    if (PAID_FAMILY.has(o.paymentStatus)) {
      verifiedPurchaseCount += 1;
      const paidTs = o.paidAt ?? o.confirmedAt ?? o.createdAt;
      if (!firstPurchaseAt || paidTs < firstPurchaseAt) firstPurchaseAt = paidTs;
      if (!lastPurchaseAt || paidTs > lastPurchaseAt) lastPurchaseAt = paidTs;
      grossPaidPaise += acct.payablePaise;
      confirmedRefundsPaise += acct.confirmedRefundedPaise;
      if (acct.hasUnknownLegacyPartialRefund) hasUnknownLegacyPartialRefund = true;
    } else {
      unpaidOrderCount += 1;
    }

    activity.push({
      at: o.createdAt.toISOString(),
      label: `Order ${o.orderReference} placed`,
      detail: `${o.orderStatus} · ${o.paymentStatus}`,
    });

    if (canViewPii) {
      for (const a of o.addresses) {
        const sig = `${a.type}|${a.addressLine1}|${a.postalCode}|${a.city}`;
        if (!addressSeen.has(sig)) {
          addressSeen.set(sig, {
            type: a.type,
            recipientName: a.recipientName,
            addressLine1: a.addressLine1,
            locality: a.locality,
            landmark: a.landmark,
            city: a.city,
            stateName: a.stateName,
            stateCode: a.stateCode,
            postalCode: a.postalCode,
            lastUsedAt: o.createdAt.toISOString(),
            orderReference: o.orderReference,
          });
        }
      }
    }

    for (const c of o.cancellationRequests) {
      cancellations.push({
        id: c.id,
        orderId: o.id,
        orderReference: o.orderReference,
        status: c.status,
        reason: c.reason,
        requestedAt: c.requestedAt.toISOString(),
      });
    }
    for (const r of o.returnCases) {
      returns.push({
        id: r.id,
        caseReference: r.caseReference,
        orderId: o.id,
        orderReference: o.orderReference,
        issueCategory: r.issueCategory,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      });
    }
    for (const rf of o.refunds) {
      refunds.push({
        id: rf.id,
        refundReference: rf.refundReference,
        orderId: o.id,
        orderReference: o.orderReference,
        status: rf.status,
        requestedAmountInr: rf.requestedAmountInr.toFixed(2),
        confirmedRefundedAmountInr: rf.confirmedRefundedAmountInr ? rf.confirmedRefundedAmountInr.toFixed(2) : null,
        requestedAt: rf.requestedAt.toISOString(),
      });
    }
  }

  for (const c of consents) {
    if (c.withdrawnAt) {
      activity.push({
        at: c.withdrawnAt.toISOString(),
        label: "Marketing consent withdrawn",
        detail: `${c.source} · v${c.wordingVersion}`,
      });
    } else if (c.consented && c.consentedAt) {
      activity.push({
        at: c.consentedAt.toISOString(),
        label: "Marketing consent recorded",
        detail: `${c.source} · v${c.wordingVersion}`,
      });
    }
  }
  activity.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const latestOrder = orders[0];
  const gstOrder = orders.find((o) => o.gstInvoiceRequested);
  const netCalculable = !hasUnknownLegacyPartialRefund;
  const netPaise = Math.max(0, grossPaidPaise - confirmedRefundsPaise);
  const avgPaise =
    verifiedPurchaseCount > 0 && netCalculable ? Math.round(grossPaidPaise / verifiedPurchaseCount) : null;

  return {
    ok: true,
    customer: {
      identityKey: canViewPii ? identityKey : customerKeyEncoded.slice(0, 12),
      customerKeyEncoded,
      displayName: note?.displayNameOverride?.trim() || latestOrder.customerName,
      snapshotDisplayName: latestOrder.customerName,
      email: canViewPii ? identityKey : maskEmail(identityKey),
      mobile: canViewPii ? (note?.phoneOverride?.trim() || latestOrder.customerMobile) : maskPhone(latestOrder.customerMobile),
      phoneOverride: canViewPii ? (note?.phoneOverride ?? null) : null,
      internalNote: note?.internalNote ?? null,
      businessLegalName: canViewPii ? (gstOrder?.businessLegalName ?? null) : null,
      gstin: canViewPii ? (gstOrder?.gstin ?? null) : null,
      customerType: verifiedPurchaseCount > 0 ? "PURCHASING" : "UNPAID_ONLY",
      piiRedacted: !canViewPii,
      fixtureMode,
      hasPotentialDuplicatePhone: sharedPhoneCount.length > 0,
      metrics: {
        totalOrders: orders.length,
        verifiedPurchaseCount,
        unpaidOrderCount,
        firstPurchaseAt: firstPurchaseAt ? firstPurchaseAt.toISOString() : null,
        lastPurchaseAt: lastPurchaseAt ? lastPurchaseAt.toISOString() : null,
        verifiedPurchaseTotalInr: paiseStr(grossPaidPaise),
        confirmedRefundsTotalInr: paiseStr(confirmedRefundsPaise),
        netSpendingInr: netCalculable ? paiseStr(netPaise) : null,
        netSpendingCalculable: netCalculable,
        averageOrderValueInr: avgPaise !== null ? paiseStr(avgPaise) : null,
        hasUnknownLegacyPartialRefund,
      },
      orders: orders.map((o) => {
        const acct = computeOrderRefundAccounting({
          finalPayableAmountInr: o.finalPayableAmountInr,
          paymentStatus: o.paymentStatus,
          refunds: o.refunds,
        });
        return {
          id: o.id,
          orderReference: o.orderReference,
          createdAt: o.createdAt.toISOString(),
          paidAt: o.paidAt ? o.paidAt.toISOString() : null,
          orderStatus: o.orderStatus,
          paymentStatus: o.paymentStatus,
          finalPayableAmountInr: o.finalPayableAmountInr.toFixed(2),
          confirmedRefundedAmountInr: acct.confirmedRefundedTotalInr,
          itemCount: o.items.reduce((s, it) => s + it.quantity, 0),
        };
      }),
      addresses: Array.from(addressSeen.values()),
      cancellations,
      returns,
      refunds,
      consentStatus: deriveConsentStatus(consents),
      consentHistory: consents.map(
        (c): CustomerConsentRecordDto => ({
          id: c.id,
          consented: c.consented,
          source: c.source,
          wordingVersion: c.wordingVersion,
          wordingText: c.wordingText,
          orderReference: c.order?.orderReference ?? null,
          consentedAt: c.consentedAt ? c.consentedAt.toISOString() : null,
          withdrawnAt: c.withdrawnAt ? c.withdrawnAt.toISOString() : null,
          createdAt: c.createdAt.toISOString(),
        }),
      ),
      activity,
    },
  };
}

/**
 * Updates ONLY the current-profile note/display overlay.
 * Never rewrites historical snapshots inside Order or OrderAddress tables!
 */
export async function updateCustomerProfileOverlay(
  customerKeyEncoded: string,
  input: {
    displayNameOverride?: string | null;
    phoneOverride?: string | null;
    internalNote?: string | null;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const identityKey = decodeCustomerKey(customerKeyEncoded);
  if (!identityKey) {
    return { ok: false, status: 404, code: "CUSTOMER_NOT_FOUND", message: "Invalid customer identifier." };
  }

  const displayName = input.displayNameOverride?.trim().slice(0, 120) || null;
  const phone = input.phoneOverride?.trim().slice(0, 24) || null;
  const note = input.internalNote?.trim().slice(0, 1000) || null;

  await db.customerProfileNote.upsert({
    where: { identityKey },
    create: {
      identityKey,
      displayNameOverride: displayName,
      phoneOverride: phone,
      internalNote: note,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      displayNameOverride: displayName,
      phoneOverride: phone,
      internalNote: note,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "CUSTOMER_PROFILE_OVERLAY_UPDATED",
      targetType: "CustomerProfileNote",
      targetRef: encodeCustomerKey(identityKey).slice(0, 24),
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { updatedFields: [displayName !== null ? "displayNameOverride" : null, phone !== null ? "phoneOverride" : null, note !== null ? "internalNote" : null].filter(Boolean) },
    },
    db,
  );

  return { ok: true };
}

/**
 * Authorized recording of a marketing consent withdrawal.
 * Administrators can NEVER invent or grant customer marketing consent.
 */
export async function withdrawCustomerMarketingConsent(
  customerKeyEncoded: string,
  reason: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; withdrawnCount: number } | ServiceError> {
  const identityKey = decodeCustomerKey(customerKeyEncoded);
  if (!identityKey) {
    return { ok: false, status: 404, code: "CUSTOMER_NOT_FOUND", message: "Invalid customer identifier." };
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    return { ok: false, status: 422, code: "REASON_REQUIRED", message: "Provide a brief reason for recording this withdrawal." };
  }

  const now = new Date();
  const activeRecords = await db.marketingConsentRecord.findMany({
    where: { email: identityKey, consented: true, withdrawnAt: null },
  });

  if (activeRecords.length === 0) {
    return {
      ok: false,
      status: 422,
      code: "NO_ACTIVE_CONSENT",
      message: "No active marketing consent exists to withdraw.",
    };
  }

  await db.marketingConsentRecord.updateMany({
    where: { id: { in: activeRecords.map((r) => r.id) } },
    data: { withdrawnAt: now },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "MARKETING_CONSENT_WITHDRAWN",
      targetType: "MarketingConsentRecord",
      targetRef: encodeCustomerKey(identityKey).slice(0, 24),
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { withdrawnCount: activeRecords.length, reason: cleanReason.slice(0, 300) },
    },
    db,
  );

  return { ok: true, withdrawnCount: activeRecords.length };
}
