import "server-only";
import type { EmailTemplateDto, EmailTemplateKey } from "@shared/phase10b";
import type { AdminProfileDto } from "@shared/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

export type TemplateDefinition = {
  key: EmailTemplateKey;
  category: "CUSTOMER" | "ADMIN";
  name: string;
  isEssential: boolean;
  subject: string;
  allowedPlaceholders: string[];
  bodyHtml: string;
};

function wrapBrandedEmail(heading: string, innerHtml: string, cta?: { label: string; urlVar: string }): string {
  const ctaBlock = cta
    ? `<p style="margin:24px 0 8px;"><a href="{{${cta.urlVar}}}" style="display:inline-block;background:#102B3F;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">${cta.label}</a></p>`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F4F5F2;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#171B1E;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F2;padding:28px 14px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E2E6E8;border-radius:12px;overflow:hidden;">
        <tr>
          <td style="background:#102B3F;padding:20px 28px;">
            <p style="margin:0;font-size:16px;font-weight:700;letter-spacing:0.04em;color:#FFFFFF;">RV BROTHERS</p>
            <p style="margin:2px 0 0;font-size:11px;letter-spacing:0.08em;color:#CBD5E1;text-transform:uppercase;">Business Consortium</p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;font-size:15px;line-height:1.65;color:#171B1E;">
            <h1 style="margin:0 0 14px;font-size:21px;line-height:1.3;color:#102B3F;font-weight:700;">${heading}</h1>
            ${innerHtml}
            ${ctaBlock}
          </td>
        </tr>
        <tr>
          <td style="background:#F8FAFC;border-top:1px solid #E2E6E8;padding:16px 28px;font-size:12px;color:#64748B;line-height:1.5;">
            RV Brothers Business Consortium · Official Transactional Communication<br/>
            This is a service notification regarding your order, enquiry, or account. Please do not share OTP codes or security links with anyone.
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export const DEFAULT_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [
  {
    key: "ENQUIRY_REPLY", category: "CUSTOMER", name: "Enquiry Response", isEssential: true,
    subject: "RV Brothers response — {{reference}}",
    allowedPlaceholders: ["reference", "message"],
    bodyHtml: wrapBrandedEmail("A response to your enquiry", "<p>Enquiry reference: {{reference}}</p><p style=\"white-space:pre-wrap\">{{message}}</p>"),
  },
  // 12 Customer notifications
  {
    key: "ORDER_CONFIRMED",
    category: "CUSTOMER",
    name: "Order Confirmation",
    isEssential: true,
    subject: "Order Confirmed — {{orderReference}} | RV Brothers",
    allowedPlaceholders: ["customerName", "orderReference", "orderTotal", "paymentStatus", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Thank you for your order",
      "<p>Hi {{customerName}},</p><p>Your payment has been verified and order <strong>{{orderReference}}</strong> is now confirmed.</p><p><strong>Order Total:</strong> ₹{{orderTotal}} ({{paymentStatus}})</p><p>We typically dispatch orders within 1–2 business days.</p>",
      { label: "Track Your Order", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "PAYMENT_STATUS_UPDATE",
    category: "CUSTOMER",
    name: "Payment Status Update",
    isEssential: true,
    subject: "Payment Update for {{orderReference}} | RV Brothers",
    allowedPlaceholders: ["customerName", "orderReference", "paymentStatus", "message", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Payment status update",
      "<p>Hi {{customerName}},</p><p>Payment status for order <strong>{{orderReference}}</strong> is now <strong>{{paymentStatus}}</strong>.</p><p>{{message}}</p>",
      { label: "View Order", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "ORDER_SHIPPED",
    category: "CUSTOMER",
    name: "Order Dispatched",
    isEssential: true,
    subject: "Order Dispatched — {{orderReference}} | RV Brothers",
    allowedPlaceholders: ["customerName", "orderReference", "courierName", "trackingNumber", "estimatedDelivery", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Your order has been dispatched",
      "<p>Hi {{customerName}},</p><p>Order <strong>{{orderReference}}</strong> has been dispatched via <strong>{{courierName}}</strong>.</p><p><strong>AWB / Tracking Number:</strong> {{trackingNumber}}<br/><strong>Estimated Delivery:</strong> {{estimatedDelivery}}</p>",
      { label: "Track Shipment", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "ORDER_DELIVERED",
    category: "CUSTOMER",
    name: "Order Delivered",
    isEssential: false,
    subject: "Order Delivered — {{orderReference}} | RV Brothers",
    allowedPlaceholders: ["customerName", "orderReference", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Your order has been delivered",
      "<p>Hi {{customerName}},</p><p>Your order <strong>{{orderReference}}</strong> has been marked delivered. Thank you for choosing RV Brothers.</p>",
      { label: "View Order Details", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "CANCELLATION_ACKNOWLEDGED",
    category: "CUSTOMER",
    name: "Cancellation Request Acknowledgement",
    isEssential: true,
    subject: "Cancellation Request Received — {{orderReference}}",
    allowedPlaceholders: ["customerName", "orderReference", "reason", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Cancellation request received",
      "<p>Hi {{customerName}},</p><p>We have received your cancellation request for order <strong>{{orderReference}}</strong>. Cancellation requests are reviewed manually by our team.</p><p><strong>Submitted reason:</strong> {{reason}}</p>",
      { label: "Track Status", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "CANCELLATION_DECIDED",
    category: "CUSTOMER",
    name: "Cancellation Decision",
    isEssential: true,
    subject: "Cancellation Update — {{orderReference}}",
    allowedPlaceholders: ["customerName", "orderReference", "decision", "decisionNote", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Cancellation request update",
      "<p>Hi {{customerName}},</p><p>Your cancellation request for order <strong>{{orderReference}}</strong> has been marked <strong>{{decision}}</strong>.</p><p>{{decisionNote}}</p>",
      { label: "View Order", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "RETURN_ACKNOWLEDGED",
    category: "CUSTOMER",
    name: "Return Request Acknowledgement",
    isEssential: true,
    subject: "Return / Replacement Request Received — {{orderReference}}",
    allowedPlaceholders: ["customerName", "orderReference", "caseReference", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Return request received",
      "<p>Hi {{customerName}},</p><p>We have received your return/replacement case <strong>{{caseReference}}</strong> for order <strong>{{orderReference}}</strong>. Our team will review it promptly.</p>",
      { label: "View Order", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "REPLACEMENT_SHIPPED",
    category: "CUSTOMER",
    name: "Replacement Shipment Dispatched",
    isEssential: true,
    subject: "Replacement Dispatched — {{orderReference}}",
    allowedPlaceholders: ["customerName", "orderReference", "courierName", "trackingNumber", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Replacement shipment dispatched",
      "<p>Hi {{customerName}},</p><p>Your replacement shipment for order <strong>{{orderReference}}</strong> has been dispatched via <strong>{{courierName}}</strong> (AWB: <strong>{{trackingNumber}}</strong>).</p>",
      { label: "Track Replacement", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "REFUND_INITIATED",
    category: "CUSTOMER",
    name: "Refund Initiated",
    isEssential: true,
    subject: "Refund Approved / Initiated — {{refundReference}}",
    allowedPlaceholders: ["customerName", "orderReference", "refundReference", "approvedAmountInr", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Refund approved",
      "<p>Hi {{customerName}},</p><p>A refund of <strong>₹{{approvedAmountInr}}</strong> (Ref: <strong>{{refundReference}}</strong>) has been approved for order <strong>{{orderReference}}</strong>. Initiation is targeted within 5 business days; actual bank credit timelines depend on your payment provider.</p>",
      { label: "View Order", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "REFUND_COMPLETED",
    category: "CUSTOMER",
    name: "Refund Completed",
    isEssential: true,
    subject: "Refund Processed — {{refundReference}}",
    allowedPlaceholders: ["customerName", "orderReference", "refundReference", "confirmedAmountInr", "trackingUrl"],
    bodyHtml: wrapBrandedEmail(
      "Refund completed",
      "<p>Hi {{customerName}},</p><p>Your refund of <strong>₹{{confirmedAmountInr}}</strong> (Ref: <strong>{{refundReference}}</strong>) for order <strong>{{orderReference}}</strong> has been confirmed by our payment provider.</p>",
      { label: "View Order", urlVar: "trackingUrl" },
    ),
  },
  {
    key: "ORDER_TRACKING_OTP",
    category: "CUSTOMER",
    name: "Order Tracking Verification OTP",
    isEssential: true,
    subject: "Your Order Tracking Code — {{orderReference}}",
    allowedPlaceholders: ["orderReference", "otpCode", "expiryMinutes"],
    bodyHtml: wrapBrandedEmail(
      "Verify your order tracking access",
      "<p>Use the one-time verification code below to view order <strong>{{orderReference}}</strong>:</p><p style='font-size:28px;font-weight:700;letter-spacing:0.22em;color:#102B3F;background:#F4F6F9;border:1px solid #E2E6EB;border-radius:8px;padding:14px 18px;text-align:center;'>{{otpCode}}</p><p>This code expires in <strong>{{expiryMinutes}} minutes</strong>. If you did not request this code, you can safely ignore this email.</p>",
    ),
  },
  {
    key: "ENQUIRY_ACKNOWLEDGED",
    category: "CUSTOMER",
    name: "Business Enquiry Acknowledgement",
    isEssential: true,
    subject: "We received your enquiry — {{enquiryReference}} | RV Brothers",
    allowedPlaceholders: ["customerName", "enquiryReference", "subject"],
    bodyHtml: wrapBrandedEmail(
      "Thank you for contacting RV Brothers",
      "<p>Hi {{customerName}},</p><p>We have received your business enquiry <strong>{{enquiryReference}}</strong> regarding <em>{{subject}}</em>. Our team will respond shortly.</p>",
    ),
  },
  // 6 Admin communications
  {
    key: "ADMIN_ACCOUNT_ACTIVATION",
    category: "ADMIN",
    name: "Admin Account Activation",
    isEssential: true,
    subject: "Activate Your RV Brothers Admin Account",
    allowedPlaceholders: ["adminName", "activationUrl", "expiryHours"],
    bodyHtml: wrapBrandedEmail(
      "Activate your administrator account",
      "<p>Hello {{adminName}},</p><p>An RV Brothers administrator account has been prepared for you. This activation link expires in <strong>{{expiryHours}} hours</strong>.</p>",
      { label: "Activate Account", urlVar: "activationUrl" },
    ),
  },
  {
    key: "ADMIN_PASSWORD_RESET",
    category: "ADMIN",
    name: "Admin Password Reset",
    isEssential: true,
    subject: "Reset Your RV Brothers Admin Password",
    allowedPlaceholders: ["adminName", "resetUrl", "expiryMinutes"],
    bodyHtml: wrapBrandedEmail(
      "Password reset request",
      "<p>Hello {{adminName}},</p><p>We received a request to reset your RV Brothers Admin password. This link expires in <strong>{{expiryMinutes}} minutes</strong>.</p>",
      { label: "Reset Password", urlVar: "resetUrl" },
    ),
  },
  {
    key: "ADMIN_NEW_ORDER",
    category: "ADMIN",
    name: "Admin New Order Alert",
    isEssential: false,
    subject: "New Confirmed Order — {{orderReference}}",
    allowedPlaceholders: ["orderReference", "orderTotal", "adminUrl"],
    bodyHtml: wrapBrandedEmail(
      "New confirmed order",
      "<p>Order <strong>{{orderReference}}</strong> (₹{{orderTotal}}) has been confirmed and is ready for processing.</p>",
      { label: "Open Order in Admin", urlVar: "adminUrl" },
    ),
  },
  {
    key: "ADMIN_NEW_ENQUIRY",
    category: "ADMIN",
    name: "Admin New Enquiry Alert",
    isEssential: false,
    subject: "New Business Enquiry — {{enquiryReference}}",
    allowedPlaceholders: ["enquiryReference", "subject", "adminUrl"],
    bodyHtml: wrapBrandedEmail(
      "New business enquiry received",
      "<p>Enquiry <strong>{{enquiryReference}}</strong> has been submitted: <em>{{subject}}</em>.</p>",
      { label: "View Enquiries", urlVar: "adminUrl" },
    ),
  },
  {
    key: "ADMIN_NEW_PENDING_REVIEW",
    category: "ADMIN",
    name: "Admin Pending Review Alert",
    isEssential: false,
    subject: "New Product Review Pending Moderation — {{productName}}",
    allowedPlaceholders: ["productName", "rating", "adminUrl"],
    bodyHtml: wrapBrandedEmail(
      "Review awaiting moderation",
      "<p>A new <strong>{{rating}}-star</strong> review was submitted for <strong>{{productName}}</strong> and is pending approval.</p>",
      { label: "Moderate Reviews", urlVar: "adminUrl" },
    ),
  },
  {
    key: "ADMIN_PAYMENT_EXCEPTION",
    category: "ADMIN",
    name: "Admin Payment Reconciliation Exception",
    isEssential: true,
    subject: "Action Required: Payment Exception — {{orderReference}}",
    allowedPlaceholders: ["orderReference", "exceptionCode", "details", "adminUrl"],
    bodyHtml: wrapBrandedEmail(
      "Payment reconciliation exception",
      "<p>A payment exception (<strong>{{exceptionCode}}</strong>) occurred for order <strong>{{orderReference}}</strong>.</p><p>{{details}}</p>",
      { label: "Inspect Payments", urlVar: "adminUrl" },
    ),
  },
];

const DEFAULT_TEMPLATE_MAP = new Map(DEFAULT_EMAIL_TEMPLATES.map((t) => [t.key, t]));

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Renders a template using strictly allowlisted HTML-escaped placeholder substitution.
 * Unknown placeholders are stripped safely.
 */
export function renderSafeEmailTemplate(
  key: EmailTemplateKey,
  subject: string,
  bodyHtml: string,
  variables: Record<string, string | number | null | undefined>,
): { subject: string; html: string } {
  const def = DEFAULT_TEMPLATE_MAP.get(key);
  const allowed = new Set(def?.allowedPlaceholders ?? []);

  const substitute = (tpl: string, escapeValues: boolean) =>
    tpl.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, rawKey: string) => {
      if (!allowed.has(rawKey)) return "";
      const rawVal = variables[rawKey];
      const str = rawVal === null || rawVal === undefined ? "" : String(rawVal);
      if (escapeValues) {
        // Basic URL safety for href vars
        if (rawKey.toLowerCase().includes("url") && str && !/^https?:\/\//i.test(str)) {
          return "";
        }
        return escapeHtml(str);
      }
      return str.replace(/[\r\n]+/g, " ").trim();
    });

  return {
    subject: substitute(subject, false).slice(0, 240),
    html: substitute(bodyHtml, true),
  };
}

export async function ensureDefaultEmailTemplatesSeeded(db: PrismaClient = getPrisma()): Promise<void> {
  for (const def of DEFAULT_EMAIL_TEMPLATES) {
    await db.emailTemplate.upsert({
      where: { key: def.key },
      create: {
        key: def.key,
        category: def.category,
        name: def.name,
        subject: def.subject,
        bodyHtml: def.bodyHtml,
        isEssential: def.isEssential,
        isEnabled: true,
        version: 1,
      },
      update: {},
    });
  }
}

export async function listEmailTemplatesDto(db: PrismaClient = getPrisma()): Promise<EmailTemplateDto[]> {
  await ensureDefaultEmailTemplatesSeeded(db);
  const rows = await db.emailTemplate.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return rows.map((r) => {
    const def = DEFAULT_TEMPLATE_MAP.get(r.key as EmailTemplateKey);
    return {
      id: r.id,
      key: r.key as EmailTemplateKey,
      category: r.category,
      name: r.name,
      subject: r.subject,
      bodyHtml: r.bodyHtml,
      isEssential: r.isEssential,
      isEnabled: r.isEssential ? true : r.isEnabled,
      version: r.version,
      allowedPlaceholders: def?.allowedPlaceholders ?? [],
      updatedByEmail: r.updatedByEmail,
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function updateEmailTemplate(
  key: EmailTemplateKey,
  input: { subject: string; bodyHtml: string; isEnabled?: boolean },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; template: EmailTemplateDto } | ServiceError> {
  const def = DEFAULT_TEMPLATE_MAP.get(key);
  if (!def) {
    return { ok: false, status: 404, code: "TEMPLATE_NOT_FOUND", message: "Email template not found." };
  }
  await ensureDefaultEmailTemplatesSeeded(db);
  const existing = await db.emailTemplate.findUniqueOrThrow({ where: { key } });

  const subject = input.subject.trim().slice(0, 240);
  const bodyHtml = input.bodyHtml.trim();
  if (subject.length < 3 || bodyHtml.length < 20) {
    return { ok: false, status: 422, code: "INVALID_TEMPLATE", message: "Subject and HTML body are required." };
  }
  // Essential transactional/security notifications cannot be disabled silently
  const nextEnabled = def.isEssential ? true : (input.isEnabled ?? existing.isEnabled);

  const nextVersion = existing.version + 1;
  const updated = await db.$transaction(async (tx) => {
    await tx.emailTemplateVersion.create({
      data: {
        templateId: existing.id,
        version: existing.version,
        subject: existing.subject,
        bodyHtml: existing.bodyHtml,
        changedByAdminId: actor.admin.id,
        changedByEmail: actor.admin.email,
      },
    });
    return tx.emailTemplate.update({
      where: { id: existing.id },
      data: {
        subject,
        bodyHtml,
        isEnabled: nextEnabled,
        version: nextVersion,
        updatedByAdminId: actor.admin.id,
        updatedByEmail: actor.admin.email,
      },
    });
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "EMAIL_TEMPLATE_UPDATED",
      targetType: "EmailTemplate",
      targetRef: key,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { version: nextVersion, isEnabled: nextEnabled },
    },
    db,
  );

  return {
    ok: true,
    template: {
      id: updated.id,
      key,
      category: updated.category,
      name: updated.name,
      subject: updated.subject,
      bodyHtml: updated.bodyHtml,
      isEssential: updated.isEssential,
      isEnabled: updated.isEnabled,
      version: updated.version,
      allowedPlaceholders: def.allowedPlaceholders,
      updatedByEmail: updated.updatedByEmail,
      updatedAt: updated.updatedAt.toISOString(),
    },
  };
}

export async function restoreDefaultEmailTemplate(
  key: EmailTemplateKey,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; template: EmailTemplateDto } | ServiceError> {
  const def = DEFAULT_TEMPLATE_MAP.get(key);
  if (!def) {
    return { ok: false, status: 404, code: "TEMPLATE_NOT_FOUND", message: "Email template not found." };
  }
  return updateEmailTemplate(key, { subject: def.subject, bodyHtml: def.bodyHtml, isEnabled: true }, actor, db);
}
