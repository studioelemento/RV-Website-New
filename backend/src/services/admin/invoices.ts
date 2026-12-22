import "server-only";
import {
  formatRule46DocumentNumber,
  resolveCreditNoteStatutoryDeadline,
  resolveIndianFinancialYear,
  type BusinessRegistrationCategory,
  type CreditNoteDto,
  type CreditNoteKind,
  type SupplierInvoiceSettingsDto,
  type TaxInvoiceDto,
} from "@shared/admin-phase9b";
import type { AdminProfileDto } from "@shared/admin";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { withCartTx } from "@/db/cart";
import { lockOrderRow } from "@/db/orders";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { decimalToPaise } from "@/services/admin/order-refunds";
import { paiseToDecimal } from "@/services/commercial/tax";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function paiseStr(paise: number): string {
  return paiseToDecimal(paise).toFixed(2);
}

function computeMissingSupplierFields(s: {
  legalBusinessName: string | null;
  registeredAddressLine1: string | null;
  city: string | null;
  stateCode: string | null;
  stateName: string | null;
  postalCode: string | null;
  gstin: string | null;
  registrationCategory: string;
}): string[] {
  const missing: string[] = [];
  if (!s.legalBusinessName?.trim()) missing.push("Legal business name");
  if (!s.registeredAddressLine1?.trim()) missing.push("Registered address line 1");
  if (!s.city?.trim()) missing.push("City");
  if (!s.stateCode?.trim() || !s.stateName?.trim()) missing.push("Supplier state and state code");
  if (!s.postalCode?.trim()) missing.push("Postal code");
  if (s.registrationCategory === "UNSPECIFIED") missing.push("GST registration category");
  if (s.registrationCategory === "REGULAR" || s.registrationCategory === "COMPOSITION") {
    if (!s.gstin?.trim() || !GSTIN_RE.test(s.gstin.trim())) missing.push("Valid 15-character GSTIN");
  }
  return missing;
}

export async function getSupplierInvoiceSettingsDto(
  db: PrismaClient = getPrisma(),
): Promise<SupplierInvoiceSettingsDto> {
  const row = await db.supplierInvoiceSettings.findUnique({ where: { id: "default" } });
  const base = {
    legalBusinessName: row?.legalBusinessName ?? null,
    tradingName: row?.tradingName ?? null,
    registeredAddressLine1: row?.registeredAddressLine1 ?? null,
    registeredAddressLine2: row?.registeredAddressLine2 ?? null,
    city: row?.city ?? null,
    stateCode: row?.stateCode ?? null,
    stateName: row?.stateName ?? null,
    postalCode: row?.postalCode ?? null,
    gstin: row?.gstin ?? null,
    pan: row?.pan ?? null,
    registrationCategory: (row?.registrationCategory ?? "UNSPECIFIED") as BusinessRegistrationCategory,
    contactEmail: row?.contactEmail ?? null,
    contactPhone: row?.contactPhone ?? null,
    websiteUrl: row?.websiteUrl ?? null,
    invoiceSeriesPrefix: row?.invoiceSeriesPrefix ?? "RVB/I",
    creditNoteSeriesPrefix: row?.creditNoteSeriesPrefix ?? "RVB/C",
    eInvoicingApplicable: row?.eInvoicingApplicable ?? false,
    hsnMinDigits: row?.hsnMinDigits ?? 4,
    footerNote: row?.footerNote ?? null,
    issuanceEnabled: row?.issuanceEnabled ?? false,
    verifiedByOwnerAt: row?.verifiedByOwnerAt ? row.verifiedByOwnerAt.toISOString() : null,
    logoPath: row?.logoPath ?? "/brand/rv-brothers-logo.png",
    updatedByEmail: row?.updatedByEmail ?? null,
    updatedAt: (row?.updatedAt ?? new Date(0)).toISOString(),
  };
  const missing = computeMissingSupplierFields(base);
  return {
    ...base,
    missingRequiredForIssuance: missing,
    readyForGenuineIssuance: missing.length === 0 && base.issuanceEnabled,
  };
}

export async function updateSupplierInvoiceSettings(
  input: Partial<{
    legalBusinessName: string | null;
    tradingName: string | null;
    registeredAddressLine1: string | null;
    registeredAddressLine2: string | null;
    city: string | null;
    stateCode: string | null;
    stateName: string | null;
    postalCode: string | null;
    gstin: string | null;
    pan: string | null;
    registrationCategory: BusinessRegistrationCategory;
    contactEmail: string | null;
    contactPhone: string | null;
    websiteUrl: string | null;
    invoiceSeriesPrefix: string;
    creditNoteSeriesPrefix: string;
    eInvoicingApplicable: boolean;
    hsnMinDigits: number;
    footerNote: string | null;
    issuanceEnabled: boolean;
  }>,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; settings: SupplierInvoiceSettingsDto } | ServiceError> {
  const cleanGstin = input.gstin?.trim().toUpperCase() || null;
  if (cleanGstin && !GSTIN_RE.test(cleanGstin)) {
    return { ok: false, status: 422, code: "INVALID_GSTIN", message: "GSTIN must be a valid 15-character format." };
  }
  const invPrefix = (input.invoiceSeriesPrefix ?? "RVB/I").trim().toUpperCase();
  const cnPrefix = (input.creditNoteSeriesPrefix ?? "RVB/C").trim().toUpperCase();
  const invCheck = formatRule46DocumentNumber(invPrefix, "2627", 1);
  if (!invCheck.ok) return { ok: false, status: 422, code: "INVALID_INVOICE_PREFIX", message: invCheck.message };
  const cnCheck = formatRule46DocumentNumber(cnPrefix, "2627", 1);
  if (!cnCheck.ok) return { ok: false, status: 422, code: "INVALID_CN_PREFIX", message: cnCheck.message };

  const hsnMin = input.hsnMinDigits ?? 4;
  if (![4, 6, 8].includes(hsnMin)) {
    return { ok: false, status: 422, code: "INVALID_HSN_DIGITS", message: "HSN minimum digits must be 4, 6, or 8." };
  }

  const candidate = {
    legalBusinessName: input.legalBusinessName?.trim().slice(0, 200) || null,
    tradingName: input.tradingName?.trim().slice(0, 200) || null,
    registeredAddressLine1: input.registeredAddressLine1?.trim().slice(0, 300) || null,
    registeredAddressLine2: input.registeredAddressLine2?.trim().slice(0, 300) || null,
    city: input.city?.trim().slice(0, 120) || null,
    stateCode: input.stateCode?.trim().toUpperCase().slice(0, 2) || null,
    stateName: input.stateName?.trim().slice(0, 80) || null,
    postalCode: input.postalCode?.trim().slice(0, 12) || null,
    gstin: cleanGstin,
    pan: input.pan?.trim().toUpperCase().slice(0, 10) || null,
    registrationCategory: input.registrationCategory ?? "UNSPECIFIED",
    contactEmail: input.contactEmail?.trim().slice(0, 254) || null,
    contactPhone: input.contactPhone?.trim().slice(0, 30) || null,
    websiteUrl: input.websiteUrl?.trim().slice(0, 200) || null,
    invoiceSeriesPrefix: invPrefix,
    creditNoteSeriesPrefix: cnPrefix,
    eInvoicingApplicable: Boolean(input.eInvoicingApplicable),
    hsnMinDigits: hsnMin,
    footerNote: input.footerNote?.trim().slice(0, 500) || null,
    issuanceEnabled: Boolean(input.issuanceEnabled),
  };

  if (candidate.issuanceEnabled) {
    const missing = computeMissingSupplierFields(candidate);
    if (missing.length > 0) {
      return {
        ok: false,
        status: 422,
        code: "SUPPLIER_SETTINGS_INCOMPLETE",
        message: `Cannot enable genuine tax-document issuance until required fields are completed: ${missing.join(", ")}.`,
      };
    }
  }

  await db.supplierInvoiceSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      ...candidate,
      verifiedByOwnerAt: candidate.issuanceEnabled ? new Date() : null,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      ...candidate,
      ...(candidate.issuanceEnabled ? { verifiedByOwnerAt: new Date() } : {}),
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "SUPPLIER_INVOICE_SETTINGS_UPDATED",
      targetType: "SupplierInvoiceSettings",
      targetRef: "default",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        issuanceEnabled: candidate.issuanceEnabled,
        registrationCategory: candidate.registrationCategory,
        invoiceSeriesPrefix: candidate.invoiceSeriesPrefix,
        creditNoteSeriesPrefix: candidate.creditNoteSeriesPrefix,
      },
    },
    db,
  );

  return { ok: true, settings: await getSupplierInvoiceSettingsDto(db) };
}

/**
 * Atomic transaction-safe sequence allocator using SELECT ... FOR UPDATE.
 * Separate genuine vs preview fixture sequences prevent demo PDFs from consuming genuine numbers!
 */
async function allocateNextDocumentNumber(
  tx: Prisma.TransactionClient,
  params: {
    documentType: "TAX_INVOICE" | "CREDIT_NOTE";
    seriesPrefix: string;
    issueDate: Date;
    isPreviewFixture: boolean;
  },
): Promise<{ ok: true; documentNumber: string; financialYear: string; sequenceNumber: number } | ServiceError> {
  const fy = resolveIndianFinancialYear(params.issueDate);
  const existing = await tx.documentSequence.findUnique({
    where: {
      documentType_financialYear_seriesPrefix_isPreviewFixture: {
        documentType: params.documentType,
        financialYear: fy.label,
        seriesPrefix: params.seriesPrefix,
        isPreviewFixture: params.isPreviewFixture,
      },
    },
  });

  let seqId: string;
  if (!existing) {
    try {
      const created = await tx.documentSequence.create({
        data: {
          documentType: params.documentType,
          financialYear: fy.label,
          seriesPrefix: params.seriesPrefix,
          isPreviewFixture: params.isPreviewFixture,
          lastSequence: 0,
        },
      });
      seqId = created.id;
    } catch {
      const retry = await tx.documentSequence.findUniqueOrThrow({
        where: {
          documentType_financialYear_seriesPrefix_isPreviewFixture: {
            documentType: params.documentType,
            financialYear: fy.label,
            seriesPrefix: params.seriesPrefix,
            isPreviewFixture: params.isPreviewFixture,
          },
        },
      });
      seqId = retry.id;
    }
  } else {
    seqId = existing.id;
  }

  const rows = await tx.$queryRaw<{ lastSequence: number }[]>(
    Prisma.sql`SELECT lastSequence FROM DocumentSequence WHERE id = ${seqId} FOR UPDATE`,
  );
  const nextSeq = (rows[0]?.lastSequence ?? 0) + 1;
  const formatted = formatRule46DocumentNumber(params.seriesPrefix, fy.shortCode, nextSeq);
  if (!formatted.ok) {
    return { ok: false, status: 422, code: "DOCUMENT_NUMBER_ERROR", message: formatted.message };
  }

  await tx.documentSequence.update({
    where: { id: seqId },
    data: { lastSequence: nextSeq },
  });

  return {
    ok: true,
    documentNumber: formatted.documentNumber,
    financialYear: fy.label,
    sequenceNumber: nextSeq,
  };
}

const invoiceInclude = {
  order: { select: { id: true, orderReference: true, customerEmail: true } },
  items: { include: { creditNoteItems: { include: { creditNote: { select: { status: true } } } } } },
  creditNotes: {
    include: {
      items: { include: { invoiceItem: { select: { productName: true, sku: true, hsnCode: true } } } },
      history: { orderBy: { createdAt: "asc" as const } },
    },
    orderBy: { createdAt: "desc" as const },
  },
  history: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.TaxInvoiceInclude;

type LoadedInvoice = Prisma.TaxInvoiceGetPayload<{ include: typeof invoiceInclude }>;

export function mapCreditNoteDto(
  cn: LoadedInvoice["creditNotes"][number],
  invoiceDocNumber: string,
  orderReference: string,
): CreditNoteDto {
  return {
    id: cn.id,
    documentNumber: cn.documentNumber,
    financialYear: cn.financialYear,
    invoiceId: cn.invoiceId,
    invoiceDocumentNumber: invoiceDocNumber,
    orderId: cn.orderId,
    orderReference,
    returnCaseId: cn.returnCaseId,
    refundId: cn.refundId,
    kind: cn.kind,
    status: cn.status,
    isPreviewFixture: cn.isPreviewFixture,
    issueDate: cn.issueDate.toISOString(),
    originalInvoiceDate: cn.originalInvoiceDate.toISOString(),
    statutoryDeadlineDate: cn.statutoryDeadlineDate ? cn.statutoryDeadlineDate.toISOString() : null,
    taxReductionEligible: cn.taxReductionEligible,
    reason: cn.reason,
    currency: cn.currency,
    taxableAdjustmentInr: cn.taxableAdjustmentInr.toFixed(2),
    cgstAdjustmentInr: cn.cgstAdjustmentInr.toFixed(2),
    sgstAdjustmentInr: cn.sgstAdjustmentInr.toFixed(2),
    utgstAdjustmentInr: cn.utgstAdjustmentInr.toFixed(2),
    igstAdjustmentInr: cn.igstAdjustmentInr.toFixed(2),
    totalTaxAdjustmentInr: cn.totalTaxAdjustmentInr.toFixed(2),
    creditNoteTotalInr: cn.creditNoteTotalInr.toFixed(2),
    issuedByEmail: cn.issuedByEmail,
    items: cn.items.map((it) => ({
      id: it.id,
      invoiceItemId: it.invoiceItemId,
      productName: it.invoiceItem.productName,
      sku: it.invoiceItem.sku,
      hsnCode: it.invoiceItem.hsnCode,
      quantity: it.quantity,
      taxableAdjustmentInr: it.taxableAdjustmentInr.toFixed(2),
      cgstAdjustmentInr: it.cgstAdjustmentInr.toFixed(2),
      sgstAdjustmentInr: it.sgstAdjustmentInr.toFixed(2),
      utgstAdjustmentInr: it.utgstAdjustmentInr.toFixed(2),
      igstAdjustmentInr: it.igstAdjustmentInr.toFixed(2),
      gstAdjustmentInr: it.gstAdjustmentInr.toFixed(2),
      lineTotalAdjustmentInr: it.lineTotalAdjustmentInr.toFixed(2),
    })),
    history: cn.history.map((h) => ({
      id: h.id,
      action: h.action,
      note: h.note,
      actorEmail: h.actorEmail,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export function mapTaxInvoiceDto(inv: LoadedInvoice): TaxInvoiceDto {
  return {
    id: inv.id,
    documentNumber: inv.documentNumber,
    financialYear: inv.financialYear,
    seriesPrefix: inv.seriesPrefix,
    sequenceNumber: inv.sequenceNumber,
    orderId: inv.orderId,
    orderReference: inv.order.orderReference,
    status: inv.status,
    isPreviewFixture: inv.isPreviewFixture,
    issueDate: inv.issueDate.toISOString(),
    currency: inv.currency,
    placeOfSupplyStateCode: inv.placeOfSupplyStateCode,
    placeOfSupplyStateName: inv.placeOfSupplyStateName,
    taxSupplyType: inv.taxSupplyType,
    supplier: inv.supplierSnapshotJson as Record<string, unknown>,
    recipient: inv.recipientSnapshotJson as Record<string, unknown>,
    billingAddress: inv.billingAddressJson as Record<string, unknown>,
    deliveryAddress: inv.deliveryAddressJson as Record<string, unknown>,
    productSubtotalInr: inv.productSubtotalInr.toFixed(2),
    couponDiscountInr: inv.couponDiscountInr.toFixed(2),
    productTaxableAmountInr: inv.productTaxableAmountInr.toFixed(2),
    cgstAmountInr: inv.cgstAmountInr.toFixed(2),
    sgstAmountInr: inv.sgstAmountInr.toFixed(2),
    utgstAmountInr: inv.utgstAmountInr.toFixed(2),
    igstAmountInr: inv.igstAmountInr.toFixed(2),
    productTaxAmountInr: inv.productTaxAmountInr.toFixed(2),
    shippingChargeInr: inv.shippingChargeInr.toFixed(2),
    invoiceTotalInr: inv.invoiceTotalInr.toFixed(2),
    shippingTaxTreatmentNote: inv.shippingTaxTreatmentNote,
    issuedByEmail: inv.issuedByEmail,
    notes: inv.notes,
    items: inv.items.map((it) => {
      const credited = it.creditNoteItems.filter((c) => c.creditNote.status === "ISSUED");
      const qtyCredited = credited.reduce((s, c) => s + c.quantity, 0);
      const amtCreditedPaise = credited.reduce((s, c) => s + decimalToPaise(c.lineTotalAdjustmentInr), 0);
      return {
        id: it.id,
        orderItemId: it.orderItemId,
        productName: it.productName,
        sku: it.sku,
        hsnCode: it.hsnCode,
        unitLabel: it.unitLabel,
        quantity: it.quantity,
        unitPriceInr: it.unitPriceInr.toFixed(2),
        discountAllocatedInr: it.discountAllocatedInr.toFixed(2),
        taxableAmountInr: it.taxableAmountInr.toFixed(2),
        gstRate: it.gstRate.toFixed(2),
        cgstAmountInr: it.cgstAmountInr.toFixed(2),
        sgstAmountInr: it.sgstAmountInr.toFixed(2),
        utgstAmountInr: it.utgstAmountInr.toFixed(2),
        igstAmountInr: it.igstAmountInr.toFixed(2),
        gstAmountInr: it.gstAmountInr.toFixed(2),
        lineTotalInr: it.lineTotalInr.toFixed(2),
        alreadyCreditedQty: qtyCredited,
        alreadyCreditedAmountInr: paiseStr(amtCreditedPaise),
      };
    }),
    creditNotes: inv.creditNotes.map((cn) => mapCreditNoteDto(cn, inv.documentNumber, inv.order.orderReference)),
    history: inv.history.map((h) => ({
      id: h.id,
      action: h.action,
      note: h.note,
      actorEmail: h.actorEmail,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function issueTaxInvoiceForOrder(
  input: {
    orderId: string;
    idempotencyKey?: string | null;
    notes?: string | null;
    issueDate?: Date;
    fixtureOverrideSupplier?: Record<string, unknown>;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; invoice: TaxInvoiceDto; idempotent: boolean } | ServiceError> {
  const settings = await getSupplierInvoiceSettingsDto(db);

  return withCartTx(db, async (tx) => {
    if (input.idempotencyKey) {
      const prior = await tx.taxInvoice.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: invoiceInclude,
      });
      if (prior) {
        return { ok: true, invoice: mapTaxInvoiceDto(prior), idempotent: true };
      }
    }

    await lockOrderRow(input.orderId, tx);
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: {
        items: true,
        addresses: true,
        taxInvoices: { where: { status: { in: ["ISSUED", "DRAFT"] } }, take: 1 },
      },
    });
    if (!order) {
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
    }
    if (!["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(order.paymentStatus)) {
      return { ok: false, status: 422, code: "ORDER_NOT_PAID", message: "Invoices can only be issued for verified paid orders." };
    }
    if (order.taxInvoices.length > 0) {
      const existing = await tx.taxInvoice.findUniqueOrThrow({ where: { id: order.taxInvoices[0].id }, include: invoiceInclude });
      return { ok: true, invoice: mapTaxInvoiceDto(existing), idempotent: true };
    }

    const isFixture = order.isPreviewFixtureOrder;
    if (!isFixture && !settings.readyForGenuineIssuance) {
      return {
        ok: false,
        status: 422,
        code: "SUPPLIER_SETTINGS_INCOMPLETE",
        message:
          settings.missingRequiredForIssuance.length > 0
            ? `Complete supplier invoicing settings before issuing genuine tax invoices: ${settings.missingRequiredForIssuance.join(", ")}.`
            : "Genuine tax-document issuance is currently disabled in Invoice Settings.",
      };
    }

    // Validate historical tax snapshot completeness (never guess!)
    if (order.taxSupplyType === "UNCONFIGURED") {
      return {
        ok: false,
        status: 422,
        code: "MISSING_TAX_ALLOCATION",
        message: "Order lacks a configured tax supply type (CGST/SGST vs IGST). Cannot issue a tax invoice.",
      };
    }
    for (const it of order.items) {
      if (!it.hsnCode?.trim() || it.hsnCode.trim().length < 4) {
        return { ok: false, status: 422, code: "MISSING_HSN_CODE", message: `SKU ${it.sku} is missing a valid HSN code.` };
      }
    }

    const billAddr = order.addresses.find((a) => a.type === "BILLING") ?? order.addresses.find((a) => a.type === "DELIVERY");
    const delAddr = order.addresses.find((a) => a.type === "DELIVERY") ?? billAddr;
    if (!billAddr || !delAddr) {
      return { ok: false, status: 422, code: "MISSING_ADDRESS", message: "Order is missing billing/delivery address snapshots." };
    }

    const issueDate = input.issueDate ?? new Date();
    const seriesPrefix = isFixture ? "FX/I" : settings.invoiceSeriesPrefix;
    const allocated = await allocateNextDocumentNumber(tx, {
      documentType: "TAX_INVOICE",
      seriesPrefix,
      issueDate,
      isPreviewFixture: isFixture,
    });
    if (!allocated.ok) return allocated;

    const supplierSnapshot = (isFixture && input.fixtureOverrideSupplier
      ? input.fixtureOverrideSupplier
      : isFixture
        ? {
            legalBusinessName: "RV Brothers Fixture Entity (Test Only)",
            registeredAddressLine1: "Isolated Test Address",
            city: "Thiruvananthapuram",
            stateCode: "KL",
            stateName: "Kerala",
            postalCode: "695001",
            gstin: "32TESTF0000A1Z5",
            registrationCategory: "REGULAR",
          }
        : {
            legalBusinessName: settings.legalBusinessName,
            tradingName: settings.tradingName,
            registeredAddressLine1: settings.registeredAddressLine1,
            registeredAddressLine2: settings.registeredAddressLine2,
            city: settings.city,
            stateCode: settings.stateCode,
            stateName: settings.stateName,
            postalCode: settings.postalCode,
            gstin: settings.gstin,
            pan: settings.pan,
            registrationCategory: settings.registrationCategory,
            contactEmail: settings.contactEmail,
            contactPhone: settings.contactPhone,
          }) as Prisma.InputJsonValue;

    const recipientSnapshot = {
      fullName: order.customerName,
      email: order.customerEmail,
      mobile: order.customerMobile,
      businessLegalName: order.businessLegalName,
      gstin: order.gstin,
      wantsGstInvoice: order.gstInvoiceRequested,
    } as Prisma.InputJsonValue;

    const created = await tx.taxInvoice.create({
      data: {
        documentNumber: allocated.documentNumber,
        financialYear: allocated.financialYear,
        seriesPrefix,
        sequenceNumber: allocated.sequenceNumber,
        orderId: order.id,
        status: isFixture ? "DRAFT" : "ISSUED",
        isPreviewFixture: isFixture,
        issueDate,
        currency: order.currency,
        placeOfSupplyStateCode: delAddr.stateCode.slice(0, 2),
        placeOfSupplyStateName: delAddr.stateName,
        taxSupplyType: order.taxSupplyType,
        supplierSnapshotJson: supplierSnapshot,
        recipientSnapshotJson: recipientSnapshot,
        billingAddressJson: {
          recipientName: billAddr.recipientName,
          addressLine1: billAddr.addressLine1,
          locality: billAddr.locality,
          city: billAddr.city,
          stateCode: billAddr.stateCode,
          stateName: billAddr.stateName,
          postalCode: billAddr.postalCode,
        },
        deliveryAddressJson: {
          recipientName: delAddr.recipientName,
          addressLine1: delAddr.addressLine1,
          locality: delAddr.locality,
          city: delAddr.city,
          stateCode: delAddr.stateCode,
          stateName: delAddr.stateName,
          postalCode: delAddr.postalCode,
        },
        productSubtotalInr: order.productSubtotalInr,
        couponDiscountInr: order.couponDiscountInr,
        productTaxableAmountInr: order.productTaxableAmountInr,
        cgstAmountInr: order.cgstAmountInr,
        sgstAmountInr: order.sgstAmountInr,
        utgstAmountInr: order.utgstAmountInr,
        igstAmountInr: order.igstAmountInr,
        productTaxAmountInr: order.productTaxAmountInr,
        shippingChargeInr: order.shippingChargeInr,
        invoiceTotalInr: order.finalPayableAmountInr,
        shippingTaxTreatmentNote: "Weight-based shipping charge per historical order snapshot; verify GST rate treatment with accountant.",
        issuedByAdminId: actor.admin.id,
        issuedByEmail: actor.admin.email,
        idempotencyKey: input.idempotencyKey ?? null,
        notes: input.notes?.trim().slice(0, 500) || null,
        items: {
          create: order.items.map((it) => ({
            orderItemId: it.id,
            productName: it.productName,
            sku: it.sku,
            hsnCode: it.hsnCode,
            unitLabel: "NOS",
            quantity: it.quantity,
            unitPriceInr: it.unitEffectivePriceInr,
            discountAllocatedInr: it.couponDiscountAllocatedInr,
            taxableAmountInr: it.taxableAmountInr,
            gstRate: it.gstRate,
            cgstAmountInr: it.cgstAmountInr,
            sgstAmountInr: it.sgstAmountInr,
            utgstAmountInr: it.utgstAmountInr,
            igstAmountInr: it.igstAmountInr,
            gstAmountInr: it.gstAmountInr,
            lineTotalInr: it.lineDiscountedGrossInr,
          })),
        },
        history: {
          create: {
            action: isFixture ? "SAMPLE_DRAFT_GENERATED" : "ISSUED",
            note: isFixture ? "Sample / Draft generated from isolated fixture order." : `Issued ${allocated.documentNumber}`,
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
      include: invoiceInclude,
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "TAX_INVOICE_ISSUED",
        targetType: "TaxInvoice",
        targetRef: created.documentNumber,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: { orderReference: order.orderReference, isPreviewFixture: isFixture, totalInr: created.invoiceTotalInr.toFixed(2) },
      },
      tx as unknown as PrismaClient,
    );

    return { ok: true, invoice: mapTaxInvoiceDto(created), idempotent: false };
  });
}

export async function issueCreditNoteForInvoice(
  input: {
    invoiceId: string;
    kind: CreditNoteKind;
    reason: string;
    returnCaseId?: string | null;
    refundId?: string | null;
    idempotencyKey?: string | null;
    items: { invoiceItemId: string; quantity: number }[];
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; creditNote: CreditNoteDto; idempotent: boolean } | ServiceError> {
  const reason = input.reason.trim();
  if (reason.length < 5) {
    return { ok: false, status: 422, code: "REASON_REQUIRED", message: "Provide a clear reason for issuing a credit note." };
  }
  if (!input.items || input.items.length === 0) {
    return { ok: false, status: 422, code: "ITEMS_REQUIRED", message: "Select at least one invoice line item." };
  }

  const settings = await getSupplierInvoiceSettingsDto(db);

  return withCartTx(db, async (tx) => {
    if (input.idempotencyKey) {
      const prior = await tx.creditNote.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          invoice: { select: { documentNumber: true } },
          order: { select: { orderReference: true } },
          items: { include: { invoiceItem: { select: { productName: true, sku: true, hsnCode: true } } } },
          history: { orderBy: { createdAt: "asc" } },
        },
      });
      if (prior) {
        return { ok: true, creditNote: mapCreditNoteDto(prior, prior.invoice.documentNumber, prior.order.orderReference), idempotent: true };
      }
    }

    const invoice = await tx.taxInvoice.findUnique({
      where: { id: input.invoiceId },
      include: {
        order: { select: { id: true, orderReference: true, isPreviewFixtureOrder: true } },
        items: { include: { creditNoteItems: { include: { creditNote: { select: { status: true } } } } } },
      },
    });
    if (!invoice) {
      return { ok: false, status: 404, code: "INVOICE_NOT_FOUND", message: "Invoice not found." };
    }
    await lockOrderRow(invoice.orderId, tx);

    const isFixture = invoice.isPreviewFixture || invoice.order.isPreviewFixtureOrder;
    const now = new Date();
    const statutoryDeadline = resolveCreditNoteStatutoryDeadline(invoice.issueDate);
    const withinSection34Window = now.getTime() <= statutoryDeadline.getTime();
    const taxReductionEligible = input.kind === "GST_CREDIT_NOTE" && withinSection34Window;

    const lineCreates: {
      invoiceItemId: string;
      quantity: number;
      taxablePaise: number;
      cgstPaise: number;
      sgstPaise: number;
      utgstPaise: number;
      igstPaise: number;
      gstPaise: number;
      totalPaise: number;
    }[] = [];

    let sumTaxable = 0;
    let sumCgst = 0;
    let sumSgst = 0;
    let sumUtgst = 0;
    let sumIgst = 0;
    let sumGst = 0;
    let sumTotal = 0;

    for (const req of input.items) {
      const invItem = invoice.items.find((i) => i.id === req.invoiceItemId);
      if (!invItem) {
        return { ok: false, status: 422, code: "INVALID_INVOICE_ITEM", message: "Line item does not belong to this invoice." };
      }
      const qty = Math.floor(req.quantity);
      const alreadyQty = invItem.creditNoteItems
        .filter((c) => c.creditNote.status !== "CANCELLED")
        .reduce((s, c) => s + c.quantity, 0);
      const remainingQty = invItem.quantity - alreadyQty;
      if (qty < 1 || qty > remainingQty) {
        return {
          ok: false,
          status: 422,
          code: "EXCEEDS_CREDITABLE_QTY",
          message: `Cannot credit ${qty} of SKU ${invItem.sku}; only ${remainingQty} remaining on invoice.`,
        };
      }

      const priorLines = invItem.creditNoteItems.filter((c) => c.creditNote.status !== "CANCELLED");
      const calcLineAdj = (origPaise: number, sumPriorPaise: number) =>
        qty === remainingQty
          ? Math.max(0, origPaise - sumPriorPaise)
          : Math.round((origPaise * qty) / invItem.quantity);

      const tPaise = calcLineAdj(
        decimalToPaise(invItem.taxableAmountInr),
        priorLines.reduce((s, c) => s + decimalToPaise(c.taxableAdjustmentInr), 0),
      );
      const cPaise = taxReductionEligible
        ? calcLineAdj(
            decimalToPaise(invItem.cgstAmountInr),
            priorLines.reduce((s, c) => s + decimalToPaise(c.cgstAdjustmentInr), 0),
          )
        : 0;
      const sPaise = taxReductionEligible
        ? calcLineAdj(
            decimalToPaise(invItem.sgstAmountInr),
            priorLines.reduce((s, c) => s + decimalToPaise(c.sgstAdjustmentInr), 0),
          )
        : 0;
      const uPaise = taxReductionEligible
        ? calcLineAdj(
            decimalToPaise(invItem.utgstAmountInr),
            priorLines.reduce((s, c) => s + decimalToPaise(c.utgstAdjustmentInr), 0),
          )
        : 0;
      const iPaise = taxReductionEligible
        ? calcLineAdj(
            decimalToPaise(invItem.igstAmountInr),
            priorLines.reduce((s, c) => s + decimalToPaise(c.igstAdjustmentInr), 0),
          )
        : 0;
      const gPaise = cPaise + sPaise + uPaise + iPaise;
      const totPaise = taxReductionEligible
        ? tPaise + gPaise
        : calcLineAdj(
            decimalToPaise(invItem.lineTotalInr),
            priorLines.reduce((s, c) => s + decimalToPaise(c.lineTotalAdjustmentInr), 0),
          );

      sumTaxable += taxReductionEligible ? tPaise : totPaise;
      sumCgst += cPaise;
      sumSgst += sPaise;
      sumUtgst += uPaise;
      sumIgst += iPaise;
      sumGst += gPaise;
      sumTotal += totPaise;

      lineCreates.push({
        invoiceItemId: invItem.id,
        quantity: qty,
        taxablePaise: taxReductionEligible ? tPaise : totPaise,
        cgstPaise: cPaise,
        sgstPaise: sPaise,
        utgstPaise: uPaise,
        igstPaise: iPaise,
        gstPaise: gPaise,
        totalPaise: totPaise,
      });
    }

    const seriesPrefix = isFixture ? "FX/C" : settings.creditNoteSeriesPrefix;
    const allocated = await allocateNextDocumentNumber(tx, {
      documentType: "CREDIT_NOTE",
      seriesPrefix,
      issueDate: now,
      isPreviewFixture: isFixture,
    });
    if (!allocated.ok) return allocated;

    const created = await tx.creditNote.create({
      data: {
        documentNumber: allocated.documentNumber,
        financialYear: allocated.financialYear,
        seriesPrefix,
        sequenceNumber: allocated.sequenceNumber,
        invoiceId: invoice.id,
        orderId: invoice.orderId,
        returnCaseId: input.returnCaseId ?? null,
        refundId: input.refundId ?? null,
        kind: input.kind,
        status: isFixture ? "DRAFT" : "ISSUED",
        isPreviewFixture: isFixture,
        issueDate: now,
        originalInvoiceDate: invoice.issueDate,
        statutoryDeadlineDate: statutoryDeadline,
        taxReductionEligible,
        reason: reason.slice(0, 500),
        currency: invoice.currency,
        taxableAdjustmentInr: paiseToDecimal(sumTaxable),
        cgstAdjustmentInr: paiseToDecimal(sumCgst),
        sgstAdjustmentInr: paiseToDecimal(sumSgst),
        utgstAdjustmentInr: paiseToDecimal(sumUtgst),
        igstAdjustmentInr: paiseToDecimal(sumIgst),
        totalTaxAdjustmentInr: paiseToDecimal(sumGst),
        creditNoteTotalInr: paiseToDecimal(sumTotal),
        issuedByAdminId: actor.admin.id,
        issuedByEmail: actor.admin.email,
        idempotencyKey: input.idempotencyKey ?? null,
        items: {
          create: lineCreates.map((l) => ({
            invoiceItemId: l.invoiceItemId,
            quantity: l.quantity,
            taxableAdjustmentInr: paiseToDecimal(l.taxablePaise),
            cgstAdjustmentInr: paiseToDecimal(l.cgstPaise),
            sgstAdjustmentInr: paiseToDecimal(l.sgstPaise),
            utgstAdjustmentInr: paiseToDecimal(l.utgstPaise),
            igstAdjustmentInr: paiseToDecimal(l.igstPaise),
            gstAdjustmentInr: paiseToDecimal(l.gstPaise),
            lineTotalAdjustmentInr: paiseToDecimal(l.totalPaise),
          })),
        },
        history: {
          create: {
            action: isFixture ? "SAMPLE_DRAFT_CREATED" : "ISSUED",
            note: !withinSection34Window && input.kind === "GST_CREDIT_NOTE"
              ? "Issued after Sec 34(2) deadline: treated as commercial adjustment (no GST reduction)."
              : `Issued ${allocated.documentNumber}`,
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
      include: {
        items: { include: { invoiceItem: { select: { productName: true, sku: true, hsnCode: true } } } },
        history: { orderBy: { createdAt: "asc" } },
      },
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "CREDIT_NOTE_ISSUED",
        targetType: "CreditNote",
        targetRef: created.documentNumber,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: { invoiceDoc: invoice.documentNumber, totalInr: created.creditNoteTotalInr.toFixed(2), taxReductionEligible },
      },
      tx as unknown as PrismaClient,
    );

    return {
      ok: true,
      creditNote: mapCreditNoteDto(created, invoice.documentNumber, invoice.order.orderReference),
      idempotent: false,
    };
  });
}

export async function listTaxInvoices(
  params: { search?: string; status?: string; fixturePreview?: boolean; page?: number; limit?: number },
  db: PrismaClient = getPrisma(),
) {
  const fixtureMode = process.env.NODE_ENV !== "production" && Boolean(params.fixturePreview);
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));
  const where: Prisma.TaxInvoiceWhereInput = { isPreviewFixture: fixtureMode };
  if (params.status && ["DRAFT", "ISSUED", "CANCELLED"].includes(params.status)) {
    where.status = params.status as "DRAFT" | "ISSUED" | "CANCELLED";
  }
  if (params.search?.trim()) {
    const q = params.search.trim();
    where.OR = [
      { documentNumber: { contains: q } },
      { order: { orderReference: { contains: q } } },
    ];
  }

  const [total, rows] = await Promise.all([
    db.taxInvoice.count({ where }),
    db.taxInvoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: { issueDate: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return {
    items: rows.map(mapTaxInvoiceDto),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    fixtureMode,
  };
}

export async function getTaxInvoiceById(id: string, db: PrismaClient = getPrisma()): Promise<TaxInvoiceDto | null> {
  const row = await db.taxInvoice.findUnique({ where: { id }, include: invoiceInclude });
  return row ? mapTaxInvoiceDto(row) : null;
}

export async function getCreditNoteById(id: string, db: PrismaClient = getPrisma()): Promise<CreditNoteDto | null> {
  const row = await db.creditNote.findUnique({
    where: { id },
    include: {
      invoice: { select: { documentNumber: true } },
      order: { select: { orderReference: true } },
      items: { include: { invoiceItem: { select: { productName: true, sku: true, hsnCode: true } } } },
      history: { orderBy: { createdAt: "asc" } },
    },
  });
  return row ? mapCreditNoteDto(row, row.invoice.documentNumber, row.order.orderReference) : null;
}
