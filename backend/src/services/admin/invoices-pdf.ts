import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from "pdf-lib";
import type { CreditNoteDto, TaxInvoiceDto } from "@shared/admin-phase9b";

const NAVY = rgb(16 / 255, 43 / 255, 63 / 255); // #102B3F
const SLATE = rgb(100 / 255, 116 / 255, 139 / 255); // #64748B
const DARK = rgb(23 / 255, 27 / 255, 30 / 255); // #171B1E
const BORDER = rgb(226 / 255, 230 / 255, 235 / 255); // #E2E6EB
const SURFACE = rgb(244 / 255, 246 / 255, 249 / 255); // #F4F6F9
const WHITE = rgb(1, 1, 1);
const WARN_RED = rgb(185 / 255, 28 / 255, 28 / 255);

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN = 36;
const CONTENT_W = A4_W - MARGIN * 2;

function safePdfText(val: unknown): string {
  if (val === null || val === undefined) return "";
  // Helvetica WinAnsi encoding guard: replace ₹ with "INR " and strip unsupported Unicode
  return String(val)
    .replace(/₹/g, "INR ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = safePdfText(text);
  if (!clean) return [""];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatDateInIst(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

async function tryEmbedLogo(pdf: PDFDocument) {
  const candidates = [
    path.join(process.cwd(), "..", "website", "public", "brand", "rv-brothers-logo.png"),
    path.join(process.cwd(), "..", "admin", "public", "brand", "rv-brothers-logo-dark.png"),
    path.join(process.cwd(), "public", "brand", "rv-brothers-logo.png"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        const bytes = readFileSync(p);
        return await pdf.embedPng(bytes);
      } catch {
        // continue
      }
    }
  }
  return null;
}

function stampSampleWatermark(page: PDFPage, boldFont: PDFFont) {
  page.drawText("SAMPLE / DRAFT - NOT A TAX INVOICE", {
    x: 88,
    y: 250,
    size: 28,
    font: boldFont,
    color: rgb(0.75, 0.15, 0.15),
    opacity: 0.14,
    rotate: degrees(38),
  });
}

function drawFooter(page: PDFPage, regularFont: PDFFont, pageNum: number, totalPages: number, text: string) {
  page.drawLine({
    start: { x: MARGIN, y: 36 },
    end: { x: A4_W - MARGIN, y: 36 },
    thickness: 0.5,
    color: BORDER,
  });
  page.drawText(safePdfText(text).slice(0, 100), {
    x: MARGIN,
    y: 22,
    size: 7,
    font: regularFont,
    color: SLATE,
  });
  const pgLabel = `Page ${pageNum} of ${totalPages}`;
  page.drawText(pgLabel, {
    x: A4_W - MARGIN - regularFont.widthOfTextAtSize(pgLabel, 7),
    y: 22,
    size: 7,
    font: regularFont,
    color: SLATE,
  });
}

export async function renderTaxInvoicePdf(invoice: TaxInvoiceDto): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Invoice ${invoice.documentNumber}`);
  pdf.setCreator("RV Brothers Business Consortium");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await tryEmbedLogo(pdf);
  const isSample = invoice.isPreviewFixture || invoice.status === "DRAFT";

  const pages: PDFPage[] = [];
  let page = pdf.addPage([A4_W, A4_H]);
  pages.push(page);
  let y = A4_H - MARGIN;

  const drawHeaderBanner = () => {
    page.drawRectangle({ x: 0, y: A4_H - 6, width: A4_W, height: 6, color: NAVY });
    if (logo) {
      const dims = logo.scale(0.18);
      const maxH = 38;
      const ratio = dims.height > maxH ? maxH / dims.height : 1;
      page.drawImage(logo, {
        x: MARGIN,
        y: y - dims.height * ratio,
        width: dims.width * ratio,
        height: dims.height * ratio,
      });
    } else {
      page.drawText("RV BROTHERS", { x: MARGIN, y: y - 16, size: 16, font: bold, color: NAVY });
    }

    const title = isSample ? "SAMPLE / DRAFT INVOICE" : "TAX INVOICE";
    const tw = bold.widthOfTextAtSize(title, 15);
    page.drawText(title, { x: A4_W - MARGIN - tw, y: y - 14, size: 15, font: bold, color: NAVY });
    const sub = isSample ? "Sample / Draft - Not a Tax Invoice" : "Original for Recipient";
    const sw = regular.widthOfTextAtSize(sub, 8);
    page.drawText(sub, { x: A4_W - MARGIN - sw, y: y - 27, size: 8, font: regular, color: isSample ? WARN_RED : SLATE });
    y -= 52;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: A4_W - MARGIN, y }, thickness: 1, color: BORDER });
    y -= 16;
  };

  drawHeaderBanner();

  // Meta bar
  const metaItems = [
    ["Invoice Number", invoice.documentNumber],
    ["Issue Date", formatDateInIst(invoice.issueDate)],
    ["Order Ref", invoice.orderReference],
    ["Financial Year", invoice.financialYear],
    ["Place of Supply", `${invoice.placeOfSupplyStateName} (${invoice.placeOfSupplyStateCode})`],
  ];
  page.drawRectangle({ x: MARGIN, y: y - 34, width: CONTENT_W, height: 34, color: SURFACE, borderColor: BORDER, borderWidth: 0.5 });
  const colW = CONTENT_W / metaItems.length;
  metaItems.forEach(([k, v], i) => {
    const mx = MARGIN + i * colW + 8;
    page.drawText(k.toUpperCase(), { x: mx, y: y - 12, size: 6.2, font: bold, color: SLATE });
    page.drawText(safePdfText(v), { x: mx, y: y - 25, size: 8, font: bold, color: DARK });
  });
  y -= 50;

  // Supplier vs Recipient side-by-side
  const halfW = (CONTENT_W - 14) / 2;
  const sup = invoice.supplier as Record<string, string | null | undefined>;
  const rec = invoice.recipient as Record<string, string | null | undefined>;
  const bill = invoice.billingAddress as Record<string, string | null | undefined>;
  const del = invoice.deliveryAddress as Record<string, string | null | undefined>;

  const supLines = [
    sup.legalBusinessName || "RV Brothers Business Consortium",
    sup.registeredAddressLine1 || "",
    sup.registeredAddressLine2 || "",
    [sup.city, sup.stateName, sup.postalCode].filter(Boolean).join(", "),
    sup.gstin ? `GSTIN: ${sup.gstin}` : "GSTIN: Pending owner configuration",
    sup.contactEmail ? `Email: ${sup.contactEmail}` : "",
    sup.contactPhone ? `Phone: ${sup.contactPhone}` : "",
  ].filter(Boolean);

  const recLines = [
    rec.businessLegalName || rec.fullName || "Guest Customer",
    rec.businessLegalName && rec.fullName ? `Attn: ${rec.fullName}` : "",
    bill.addressLine1 || "",
    [bill.locality, bill.city, bill.stateName, bill.postalCode].filter(Boolean).join(", "),
    rec.gstin ? `GSTIN: ${rec.gstin}` : "Unregistered / Consumer",
    del.postalCode && del.addressLine1 !== bill.addressLine1 ? `Ship to: ${del.city ?? ""} ${del.postalCode}` : "",
  ].filter(Boolean);

  page.drawText("SUPPLIER", { x: MARGIN, y, size: 7, font: bold, color: NAVY });
  page.drawText("BILL TO / RECIPIENT", { x: MARGIN + halfW + 14, y, size: 7, font: bold, color: NAVY });
  y -= 12;

  let sy = y;
  for (const l of supLines) {
    for (const wl of wrapText(l, regular, 8, halfW)) {
      page.drawText(wl, { x: MARGIN, y: sy, size: 8, font: l === supLines[0] ? bold : regular, color: DARK });
      sy -= 11;
    }
  }
  let ry = y;
  for (const l of recLines) {
    for (const wl of wrapText(l, regular, 8, halfW)) {
      page.drawText(wl, { x: MARGIN + halfW + 14, y: ry, size: 8, font: l === recLines[0] ? bold : regular, color: DARK });
      ry -= 11;
    }
  }
  y = Math.min(sy, ry) - 14;

  // Table header helper (repeated on multi-page overflow!)
  const cols = [
    { label: "Description / SKU", w: 185, align: "left" as const },
    { label: "HSN", w: 54, align: "left" as const },
    { label: "Qty", w: 32, align: "right" as const },
    { label: "Taxable", w: 66, align: "right" as const },
    { label: "Rate", w: 38, align: "right" as const },
    { label: "GST", w: 62, align: "right" as const },
    { label: "Total", w: 86.28, align: "right" as const },
  ];

  const drawTableHeader = () => {
    page.drawRectangle({ x: MARGIN, y: y - 20, width: CONTENT_W, height: 20, color: NAVY });
    let cx = MARGIN + 6;
    for (const c of cols) {
      const txt = c.label;
      const xPos = c.align === "right" ? cx + c.w - 8 - bold.widthOfTextAtSize(txt, 7.2) : cx;
      page.drawText(txt, { x: xPos, y: y - 13, size: 7.2, font: bold, color: WHITE });
      cx += c.w;
    }
    y -= 20;
  };

  drawTableHeader();

  for (const item of invoice.items) {
    const descLines = wrapText(`${item.productName} (${item.sku})`, regular, 7.5, cols[0].w - 10);
    const rowH = Math.max(22, descLines.length * 10 + 10);

    if (y - rowH < 130) {
      page = pdf.addPage([A4_W, A4_H]);
      pages.push(page);
      y = A4_H - MARGIN;
      drawHeaderBanner();
      drawTableHeader();
    }

    page.drawLine({ start: { x: MARGIN, y: y - rowH }, end: { x: A4_W - MARGIN, y: y - rowH }, thickness: 0.4, color: BORDER });

    let dy = y - 11;
    for (const dl of descLines) {
      page.drawText(dl, { x: MARGIN + 6, y: dy, size: 7.5, font: regular, color: DARK });
      dy -= 9.5;
    }

    const rowVals = [
      "",
      item.hsnCode,
      `${item.quantity} ${item.unitLabel}`,
      item.taxableAmountInr,
      `${item.gstRate}%`,
      item.gstAmountInr,
      item.lineTotalInr,
    ];
    let cx = MARGIN + 6;
    cols.forEach((c, idx) => {
      if (idx > 0) {
        const val = safePdfText(rowVals[idx]);
        const xPos = c.align === "right" ? cx + c.w - 8 - regular.widthOfTextAtSize(val, 7.5) : cx;
        page.drawText(val, { x: xPos, y: y - 12, size: 7.5, font: regular, color: DARK });
      }
      cx += c.w;
    });

    y -= rowH;
  }

  y -= 14;
  if (y < 180) {
    page = pdf.addPage([A4_W, A4_H]);
    pages.push(page);
    y = A4_H - MARGIN;
    drawHeaderBanner();
  }

  // Totals box on right
  const boxW = 240;
  const bx = A4_W - MARGIN - boxW;
  const totals: [string, string, boolean][] = [
    ["Product Subtotal (incl. GST)", `INR ${invoice.productSubtotalInr}`, false],
    ["Coupon Discount", `- INR ${invoice.couponDiscountInr}`, false],
    ["Taxable Value", `INR ${invoice.productTaxableAmountInr}`, false],
  ];
  if (Number(invoice.cgstAmountInr) > 0) totals.push(["CGST", `INR ${invoice.cgstAmountInr}`, false]);
  if (Number(invoice.sgstAmountInr) > 0) totals.push(["SGST", `INR ${invoice.sgstAmountInr}`, false]);
  if (Number(invoice.utgstAmountInr) > 0) totals.push(["UTGST", `INR ${invoice.utgstAmountInr}`, false]);
  if (Number(invoice.igstAmountInr) > 0) totals.push(["IGST", `INR ${invoice.igstAmountInr}`, false]);
  totals.push(["Weight-based Shipping", `INR ${invoice.shippingChargeInr}`, false]);
  totals.push(["Invoice Total", `INR ${invoice.invoiceTotalInr}`, true]);

  const boxH = totals.length * 16 + 14;
  page.drawRectangle({ x: bx, y: y - boxH, width: boxW, height: boxH, color: SURFACE, borderColor: BORDER, borderWidth: 0.6 });
  let ty = y - 14;
  for (const [label, value, isTotal] of totals) {
    const f = isTotal ? bold : regular;
    const sz = isTotal ? 9.5 : 8;
    if (isTotal) {
      page.drawLine({ start: { x: bx + 8, y: ty + 11 }, end: { x: bx + boxW - 8, y: ty + 11 }, thickness: 0.6, color: NAVY });
    }
    page.drawText(label, { x: bx + 10, y: ty, size: sz, font: f, color: isTotal ? NAVY : DARK });
    page.drawText(value, { x: bx + boxW - 10 - f.widthOfTextAtSize(value, sz), y: ty, size: sz, font: f, color: isTotal ? NAVY : DARK });
    ty -= 16;
  }

  // Notes on left
  const noteLines = wrapText(
    `Shipping tax note: ${invoice.shippingTaxTreatmentNote} Supply type: ${invoice.taxSupplyType}.`,
    regular,
    7.2,
    CONTENT_W - boxW - 20,
  );
  let ny = y - 10;
  for (const nl of noteLines) {
    page.drawText(nl, { x: MARGIN, y: ny, size: 7.2, font: regular, color: SLATE });
    ny -= 10;
  }

  const footerText = isSample
    ? "SAMPLE / DRAFT PREVIEW - Generated from isolated test fixture data. Not valid for tax or accounting."
    : "Computer-generated document issued by RV Brothers Business Consortium. Retain for 72 months per CGST Section 36.";

  pages.forEach((p, idx) => {
    if (isSample) stampSampleWatermark(p, bold);
    drawFooter(p, regular, idx + 1, pages.length, footerText);
  });

  return pdf.save();
}

export async function renderCreditNotePdf(note: CreditNoteDto): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Credit Note ${note.documentNumber}`);
  pdf.setCreator("RV Brothers Business Consortium");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await tryEmbedLogo(pdf);
  const isSample = note.isPreviewFixture || note.status === "DRAFT";

  const pages: PDFPage[] = [];
  const page = pdf.addPage([A4_W, A4_H]);
  pages.push(page);
  let y = A4_H - MARGIN;

  const drawHeader = () => {
    page.drawRectangle({ x: 0, y: A4_H - 6, width: A4_W, height: 6, color: NAVY });
    if (logo) {
      const dims = logo.scale(0.18);
      const maxH = 38;
      const ratio = dims.height > maxH ? maxH / dims.height : 1;
      page.drawImage(logo, { x: MARGIN, y: y - dims.height * ratio, width: dims.width * ratio, height: dims.height * ratio });
    } else {
      page.drawText("RV BROTHERS", { x: MARGIN, y: y - 16, size: 16, font: bold, color: NAVY });
    }
    const title = isSample ? "SAMPLE CREDIT NOTE" : note.kind === "GST_CREDIT_NOTE" ? "GST CREDIT NOTE" : "COMMERCIAL CREDIT NOTE";
    page.drawText(title, { x: A4_W - MARGIN - bold.widthOfTextAtSize(title, 14), y: y - 14, size: 14, font: bold, color: NAVY });
    const sub = isSample ? "Sample / Draft - Not a Tax Invoice" : note.taxReductionEligible ? "Tax liability adjustment under Section 34" : "Commercial adjustment only (no GST reduction)";
    page.drawText(sub, { x: A4_W - MARGIN - regular.widthOfTextAtSize(sub, 7.6), y: y - 27, size: 7.6, font: regular, color: isSample ? WARN_RED : SLATE });
    y -= 52;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: A4_W - MARGIN, y }, thickness: 1, color: BORDER });
    y -= 16;
  };

  drawHeader();

  const meta = [
    ["Credit Note #", note.documentNumber],
    ["Issue Date", formatDateInIst(note.issueDate)],
    ["Original Invoice", note.invoiceDocumentNumber],
    ["Order Ref", note.orderReference],
    ["Kind", note.kind === "GST_CREDIT_NOTE" ? "GST Credit Note" : "Commercial Adj."],
  ];
  page.drawRectangle({ x: MARGIN, y: y - 34, width: CONTENT_W, height: 34, color: SURFACE, borderColor: BORDER, borderWidth: 0.5 });
  const cw = CONTENT_W / meta.length;
  meta.forEach(([k, v], i) => {
    const mx = MARGIN + i * cw + 8;
    page.drawText(k.toUpperCase(), { x: mx, y: y - 12, size: 6.2, font: bold, color: SLATE });
    page.drawText(safePdfText(v), { x: mx, y: y - 25, size: 8, font: bold, color: DARK });
  });
  y -= 50;

  page.drawText(`Reason: ${safePdfText(note.reason)}`, { x: MARGIN, y, size: 8.2, font: regular, color: DARK });
  y -= 14;
  if (note.statutoryDeadlineDate) {
    page.drawText(`Section 34(2) declaration deadline: ${formatDateInIst(note.statutoryDeadlineDate)} (or GSTR-9 filing, whichever is earlier)`, {
      x: MARGIN,
      y,
      size: 7.6,
      font: regular,
      color: SLATE,
    });
    y -= 16;
  }

  // Items table
  const cols = [
    { label: "Item / SKU", w: 210 },
    { label: "HSN", w: 58 },
    { label: "Qty", w: 40 },
    { label: "Taxable Adj.", w: 72 },
    { label: "GST Adj.", w: 68 },
    { label: "Total Adj.", w: 75.28 },
  ];
  page.drawRectangle({ x: MARGIN, y: y - 20, width: CONTENT_W, height: 20, color: NAVY });
  let hx = MARGIN + 6;
  for (const c of cols) {
    page.drawText(c.label, { x: hx, y: y - 13, size: 7.2, font: bold, color: WHITE });
    hx += c.w;
  }
  y -= 20;

  for (const item of note.items) {
    const rowH = 22;
    page.drawLine({ start: { x: MARGIN, y: y - rowH }, end: { x: A4_W - MARGIN, y: y - rowH }, thickness: 0.4, color: BORDER });
    const vals = [`${item.productName} (${item.sku})`, item.hsnCode, String(item.quantity), item.taxableAdjustmentInr, item.gstAdjustmentInr, item.lineTotalAdjustmentInr];
    let rx = MARGIN + 6;
    cols.forEach((c, idx) => {
      page.drawText(safePdfText(vals[idx]).slice(0, idx === 0 ? 40 : 20), { x: rx, y: y - 13, size: 7.6, font: regular, color: DARK });
      rx += c.w;
    });
    y -= rowH;
  }

  y -= 18;
  const bw = 240;
  const bx = A4_W - MARGIN - bw;
  const rows: [string, string, boolean][] = [
    ["Taxable Adjustment", `INR ${note.taxableAdjustmentInr}`, false],
    ["CGST Adjustment", `INR ${note.cgstAdjustmentInr}`, false],
    ["SGST Adjustment", `INR ${note.sgstAdjustmentInr}`, false],
    ["IGST Adjustment", `INR ${note.igstAdjustmentInr}`, false],
    ["Total Tax Adjustment", `INR ${note.totalTaxAdjustmentInr}`, false],
    ["Credit Note Total", `INR ${note.creditNoteTotalInr}`, true],
  ];
  const bh = rows.length * 16 + 14;
  page.drawRectangle({ x: bx, y: y - bh, width: bw, height: bh, color: SURFACE, borderColor: BORDER, borderWidth: 0.6 });
  let ty = y - 14;
  for (const [k, v, tot] of rows) {
    const f = tot ? bold : regular;
    page.drawText(k, { x: bx + 10, y: ty, size: tot ? 9.5 : 8, font: f, color: tot ? NAVY : DARK });
    page.drawText(v, { x: bx + bw - 10 - f.widthOfTextAtSize(v, tot ? 9.5 : 8), y: ty, size: tot ? 9.5 : 8, font: f, color: tot ? NAVY : DARK });
    ty -= 16;
  }

  const footerText = isSample
    ? "SAMPLE / DRAFT CREDIT NOTE - Isolated test fixture data. Not valid for GST filing."
    : "Computer-generated credit note issued by RV Brothers Business Consortium. Retain for 72 months per CGST Section 36.";

  pages.forEach((p, idx) => {
    if (isSample) stampSampleWatermark(p, bold);
    drawFooter(p, regular, idx + 1, pages.length, footerText);
  });

  return pdf.save();
}
