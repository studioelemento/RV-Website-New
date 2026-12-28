export const adminSessionCookieName = "rvb_admin_session";
export const adminChallengeCookieName = "rvb_admin_mfa_challenge";
export const adminSessionHeader = "x-rvb-admin-session";
export const adminChallengeHeader = "x-rvb-admin-challenge";
export const adminProxyHeader = "x-rvb-admin-proxy";

export const adminSecurityDefaults = {
  idleTimeoutMinutes: 30,
  absoluteTimeoutHours: 12,
  mfaChallengeMinutes: 10,
  activationTokenHours: 24,
  passwordResetTokenMinutes: 30,
  maxFailedLoginAttempts: 5,
  loginLockMinutes: 15,
  maxFailedMfaAttempts: 5,
  mfaLockMinutes: 15,
  recoveryCodeCount: 10,
  passwordMinLength: 12,
  passwordMaxLength: 128,
} as const;

export const maxAdminBodyBytes = 16 * 1024;

export const adminPermissionCatalogue = [
  { key: "dashboard.read", module: "dashboard", action: "read", description: "View executive admin dashboard overview" },
  { key: "orders.read", module: "orders", action: "read", description: "View customer orders and preparation snapshots" },
  { key: "orders.customer_pii", module: "orders", action: "customer_pii", description: "View private customer contact, address, and GST details on orders" },
  { key: "orders.update", module: "orders", action: "update", description: "Update order operational status, shipments, corrections, and internal notes" },
  { key: "orders.cancel", module: "orders", action: "cancel", description: "Review and decide customer cancellation requests" },
  { key: "orders.returns", module: "orders", action: "returns", description: "Review and decide return and replacement cases" },
  { key: "orders.refund", module: "orders", action: "refund", description: "View refunds and prepare refund requests" },
  { key: "orders.refund.approve", module: "orders", action: "refund_approve", description: "Approve refund amounts and cancel refund obligations" },
  { key: "products.read", module: "products", action: "read", description: "View product catalogue entries and drafts" },
  { key: "products.create", module: "products", action: "create", description: "Create new product catalogue entries" },
  { key: "products.update", module: "products", action: "update", description: "Edit product details, descriptions, and specs" },
  { key: "products.publish", module: "products", action: "publish", description: "Publish, hide, or archive catalogue products" },
  { key: "variants.read", module: "variants", action: "read", description: "View SKUs, variant pricing, and attributes" },
  { key: "variants.manage", module: "variants", action: "manage", description: "Create and update product variants and SKU pricing" },
  { key: "categories.read", module: "categories", action: "read", description: "View product categories" },
  { key: "categories.manage", module: "categories", action: "manage", description: "Create, edit, and reorder product categories" },
  { key: "brands.read", module: "brands", action: "read", description: "View product brands" },
  { key: "brands.manage", module: "brands", action: "manage", description: "Create and update product brands" },
  { key: "inventory.read", module: "inventory", action: "read", description: "View SKU stock levels, reservations, and movements" },
  { key: "inventory.adjust", module: "inventory", action: "adjust", description: "Adjust stock quantities and reservation holds" },
  { key: "customers.read", module: "customers", action: "read", description: "View guest order customer and consent records" },
  { key: "customers.pii", module: "customers", action: "pii", description: "View private customer email, phone, address, and GST details in customer management" },
  { key: "customers.consent", module: "customers", action: "consent", description: "Record marketing consent withdrawals and current customer profile notes" },
  { key: "invoices.read", module: "invoices", action: "read", description: "View issued tax invoices, credit notes, and download invoice PDFs" },
  { key: "invoices.issue", module: "invoices", action: "issue", description: "Configure supplier invoicing settings and issue tax invoices and credit notes" },
  { key: "reviews.read", module: "reviews", action: "read", description: "View pending, approved, and hidden product reviews" },
  { key: "reviews.moderate", module: "reviews", action: "moderate", description: "Approve, reject, hide, restore, and reply to reviews" },
  { key: "coupons.read", module: "coupons", action: "read", description: "View discount coupons and usage limits" },
  { key: "coupons.manage", module: "coupons", action: "manage", description: "Create, activate, and deactivate discount coupons" },
  { key: "enquiries.read", module: "enquiries", action: "read", description: "View business enquiries and histories" },
  { key: "enquiries.manage", module: "enquiries", action: "manage", description: "Update enquiry statuses and internal notes" },
  { key: "articles.read", module: "articles", action: "read", description: "View Insights articles, drafts, and revisions" },
  { key: "articles.create", module: "articles", action: "create", description: "Create draft Insights articles" },
  { key: "articles.update", module: "articles", action: "update", description: "Edit article content, tags, and categories" },
  { key: "articles.publish", module: "articles", action: "publish", description: "Publish, schedule, or archive Insights articles" },
  { key: "corporate.read", module: "corporate", action: "read", description: "View corporate page content and settings" },
  { key: "corporate.update", module: "corporate", action: "update", description: "Update approved corporate content blocks" },
  { key: "media.read", module: "media", action: "read", description: "Browse authorised media library assets" },
  { key: "media.manage", module: "media", action: "manage", description: "Upload, tag, and retire media assets" },
  { key: "policies.read", module: "policies", action: "read", description: "View website policy drafts and version history" },
  { key: "policies.create", module: "policies", action: "create", description: "Create new draft website policy versions" },
  { key: "policies.update", module: "policies", action: "update", description: "Edit draft website policy text and metadata" },
  { key: "policies.publish", module: "policies", action: "publish", description: "Publish complete policy versions with effective dates" },
  { key: "seo.read", module: "seo", action: "read", description: "View global and per-entity SEO configuration" },
  { key: "seo.configure", module: "seo", action: "configure", description: "Update SEO metadata, canonical settings, and redirects" },
  { key: "reports.read", module: "reports", action: "read", description: "View aggregate sales, tax, and operational reports" },
  { key: "reports.export", module: "reports", action: "export", description: "Export sales, order, product, customer, tax, and inventory reports" },
  { key: "shipping.read", module: "shipping", action: "read", description: "View weight-based shipping slabs and gaps" },
  { key: "shipping.configure", module: "shipping", action: "configure", description: "Configure weight-based shipping slabs and rates" },
  { key: "tax.read", module: "tax", action: "read", description: "View HSN, GST rates, and supplier state configuration" },
  { key: "tax.configure", module: "tax", action: "configure", description: "Configure supplier tax settings and SKU tax classes" },
  { key: "payments.read", module: "payments", action: "read", description: "View payment gateway integration status and attempts" },
  { key: "payments.configure", module: "payments", action: "configure", description: "Configure payment gateway operational settings" },
  { key: "integrations.read", module: "integrations", action: "read", description: "View centralised external service integrations and readiness status" },
  { key: "integrations.manage", module: "integrations", action: "manage", description: "Configure external integration credentials, webhook secrets, modes, and connection tests" },
  { key: "notifications.read", module: "notifications", action: "read", description: "View email templates and notification delivery logs" },
  { key: "notifications.manage", module: "notifications", action: "manage", description: "Edit email templates, send test emails, and retry failed notifications" },
  { key: "scheduled_tasks.read", module: "scheduled_tasks", action: "read", description: "View scheduled maintenance job execution status and logs" },
  { key: "admin_accounts.read", module: "admin_accounts", action: "read", description: "View administrator accounts and active sessions" },
  { key: "admin_accounts.manage", module: "admin_accounts", action: "manage", description: "Provision, suspend, reactivate, and revoke admin accounts" },
  { key: "roles.read", module: "roles", action: "read", description: "View administrator roles and permissions" },
  { key: "roles.manage", module: "roles", action: "manage", description: "Assign roles and manage role permissions" },
  { key: "audit_logs.read", module: "audit_logs", action: "read", description: "Inspect security and administrative audit events" },
] as const;

export type AdminPermissionKey = (typeof adminPermissionCatalogue)[number]["key"];

export type AdminAccountStatusType =
  | "PENDING_ACTIVATION"
  | "ACTIVE"
  | "SUSPENDED"
  | "LOCKED"
  | "DEACTIVATED";

export type AdminProfileDto = {
  id: string;
  email: string;
  fullName: string;
  status: AdminAccountStatusType;
  mfaEnabled: boolean;
  mfaEnrolledAt: string | null;
  lastLoginAt: string | null;
  roles: { key: string; name: string }[];
  permissions: AdminPermissionKey[];
};

export type AdminSessionStateDto = {
  authenticated: boolean;
  admin: AdminProfileDto;
  session: {
    id: string;
    createdAt: string;
    idleExpiresAt: string;
    expiresAt: string;
  };
};

export type AdminMfaSetupDto = {
  email: string;
  issuer: string;
  manualKey: string;
  otpauthUri: string;
};

export type AdminLoginResponseDto =
  | { step: "AUTHENTICATED"; state: AdminSessionStateDto }
  | {
      step: "AUTHENTICATED";
    }
  | {
      step: "MFA_ENROLMENT_REQUIRED";
      challengeExpiresAt: string;
    }
  | {
      step: "MFA_VERIFICATION_REQUIRED";
      challengeExpiresAt: string;
    };

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateAdminPasswordStrength(password: string): string | null {
  if (password.length < adminSecurityDefaults.passwordMinLength) {
    return `Password must be at least ${adminSecurityDefaults.passwordMinLength} characters long.`;
  }
  if (password.length > adminSecurityDefaults.passwordMaxLength) {
    return `Password must not exceed ${adminSecurityDefaults.passwordMaxLength} characters.`;
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must include at least one uppercase letter.";
  }
  if (!/[a-z]/.test(password)) {
    return "Password must include at least one lowercase letter.";
  }
  if (!/[0-9]/.test(password)) {
    return "Password must include at least one number.";
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    return "Password must include at least one symbol (e.g., !@#$%^&*).";
  }
  return null;
}
