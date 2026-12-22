import type { AdminPermissionRequirement } from "./navigation";

export type AdminModuleDefinition = {
  pathname: string;
  title: string;
  description: string;
  plannedPhase: string;
  requirement: AdminPermissionRequirement;
  capabilities: readonly string[];
};

export const adminModuleDefinitions = {
  ordersAll: {
    pathname: "/orders",
    title: "All Orders",
    description: "Review customer guest orders, payment verification records, fulfilment progress, and GST invoice details.",
    plannedPhase: "Phase 9 (Admin Sales Management)",
    requirement: { permissions: ["orders.read"] },
    capabilities: [
      "Search and filter orders by reference, customer contact, payment status, and fulfilment stage.",
      "Inspect immutable item, weight-based shipping, coupon, and tax snapshots.",
      "Coordinate shipment tracking updates and customer communication once Phase 10 carrier APIs connect.",
    ],
  },
  ordersCancellations: {
    pathname: "/orders/cancellations",
    title: "Cancellation Requests",
    description: "Review customer pre-dispatch cancellation requests submitted through protected guest order pages.",
    plannedPhase: "Phase 9 (Admin Sales Management)",
    requirement: { permissions: ["orders.cancel"] },
    capabilities: [
      "Inspect pending cancellation reasons and order dispatch readiness before approval or decline.",
      "Release active inventory reservations or coordinate verified payment refunds automatically on approval.",
      "Maintain full administrative decision notes and audit timestamps.",
    ],
  },
  ordersReturns: {
    pathname: "/orders/returns",
    title: "Returns & Replacements",
    description: "Track damaged, defective, incorrect, or missing product claims and replacement shipments.",
    plannedPhase: "Phase 9A (Complete Order Management)",
    requirement: { permissions: ["orders.returns"] },
    capabilities: [
      "Record inspection outcomes, return disposition, and RV-paid return shipping eligibility.",
      "Link replacement shipments to original orders without duplicate sales or coupon usage.",
      "Preserve consumer-rights compliance records cleanly.",
    ],
  },
  ordersRefunds: {
    pathname: "/orders/refunds",
    title: "Refunds",
    description: "Track full and partial refund obligations, dual-control financial approvals, and 5-business-day initiation deadlines.",
    plannedPhase: "Phase 9A (Complete Order Management)",
    requirement: { permissions: ["orders.refund"] },
    capabilities: [
      "Prepare partial or full refund requests bounded strictly by remaining refundable balance.",
      "Enforce dedicated refund approval permission separately from refund preparation.",
      "Display verified completed refund accounting clearly until live Razorpay execution activates in Phase 10.",
    ],
  },
  productsAll: {
    pathname: "/products",
    title: "All Products",
    description: "Manage simple and variable products, commercial readiness, structured descriptions, and publication states.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["products.read"] },
    capabilities: [
      "Manage independent Short Description bullets, rich-text Long Description, and Optional Supporting Content.",
      "Configure SKU variants, exact INR pricing, sale schedules, HSN codes, GST rates, and shipping weights.",
      "Control publication status, store visibility, and purchasing eligibility safeguards.",
    ],
  },
  productsCategories: {
    pathname: "/products/categories",
    title: "Categories",
    description: "Organise store taxonomy, category hierarchy, ordering, and category-level SEO metadata.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["categories.read"] },
    capabilities: [
      "Create and structure parent/child product categories aligned to RV Brothers business verticals.",
      "Assign category display order and verify active catalogue coverage.",
    ],
  },
  productsBrands: {
    pathname: "/products/brands",
    title: "Brands",
    description: "Manage verified product brands, brand identity metadata, and catalogue filtering labels.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["brands.read"] },
    capabilities: [
      "Maintain brand names (Greenbae, MICAE, Hairoca, and future lines) and verified descriptions.",
      "Audit linked products and SKU availability per brand.",
    ],
  },
  productsAttributes: {
    pathname: "/products/attributes",
    title: "Attributes",
    description: "Define product option dimensions such as pack sizes, weights, and variant combinations.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["variants.read"] },
    capabilities: [
      "Configure reusable variant attributes and ordered option values for variable SKUs.",
      "Guarantee deterministic variant combination keys without orphaned SKU rows.",
    ],
  },
  productsInventory: {
    pathname: "/products/inventory",
    title: "Inventory",
    description: "Monitor per-SKU stock counts, active payment-window reservations, and audit stock movements.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["inventory.read"] },
    capabilities: [
      "Inspect physical on-hand stock versus active temporary checkout reservations.",
      "Record audited manual stock adjustments and low-stock thresholds.",
    ],
  },
  customers: {
    pathname: "/customers",
    title: "Customers",
    description: "Inspect guest order histories, GST business billing entities, and optional marketing consent records.",
    plannedPhase: "Phase 9 (Admin Sales Management)",
    requirement: { permissions: ["customers.read"] },
    capabilities: [
      "View customer order timelines grouped safely by normalised email/mobile without forced accounts.",
      "Inspect explicit MarketingConsentRecord opt-ins and policy acknowledgement history.",
    ],
  },
  reviews: {
    pathname: "/reviews",
    title: "Reviews",
    description: "Moderate customer-submitted pending product reviews, manage migrated reviews, and publish official RV Brothers responses.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["reviews.read"] },
    capabilities: [
      "Filter the review queue by status (Pending, Approved, Rejected, Hidden, Spam), product, rating, source, or date range.",
      "Approve, reject, hide, restore, return to pending, or bulk-moderate reviews while preserving original customer text and ratings.",
      "Write, edit, publish, and unpublish clearly labelled \"Response from RV Brothers\" replies with full audit and moderation history.",
    ],
  },
  coupons: {
    pathname: "/coupons",
    title: "Coupons",
    description: "Create and manage fixed-amount and percentage product discount codes with scope, validity, and usage limits.",
    plannedPhase: "Phase 8 (Admin Catalogue Management)",
    requirement: { permissions: ["coupons.read"] },
    capabilities: [
      "Configure fixed INR or percentage coupons with optional maximum discount caps, minimum purchase rules, and live discount preview.",
      "Restrict coupon eligibility to all products, selected products, or selected categories without altering weight-based shipping.",
      "Enforce total and guest per-customer usage limits and inspect reserved, completed, and released redemption reports.",
    ],
  },
  enquiries: {
    pathname: "/enquiries",
    title: "Enquiries",
    description: "Respond to corporate, bulk industrial, educational toy, and support enquiries from /contact.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["enquiries.read"] },
    capabilities: [
      "Triage enquiries across New, In Progress, Awaiting Response, Resolved, Closed, and Spam queues.",
      "Append internal follow-up notes and respect 24-month closed-enquiry anonymisation with legal holds.",
    ],
  },
  websiteHomepage: {
    pathname: "/website/homepage",
    title: "Homepage",
    description: "Manage curated featured showcases and corporate section copy within the approved RV Brothers design.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["corporate.read"] },
    capabilities: [
      "Curate featured products and homepage editorial spotlights safely via structured controls.",
      "Review verified corporate imagery and section copy without breaking page layout standards.",
    ],
  },
  websiteCorporatePages: {
    pathname: "/website/corporate-pages",
    title: "Corporate Pages",
    description: "Update approved corporate content for About Us and the three RV Brothers business verticals.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["corporate.read"] },
    capabilities: [
      "Edit verified division overviews, capabilities, and structured metadata.",
      "Preview updates cleanly before public publication.",
    ],
  },
  websiteInsights: {
    pathname: "/website/insights",
    title: "Insights",
    description: "Author, schedule, review revisions, and publish corporate articles for /insights.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["articles.read"] },
    capabilities: [
      "Manage articles across Draft, Scheduled, Published, and Archived workflows using safe rich text.",
      "Curate article categories, tags, related products, SEO metadata, and automatic slug redirect history.",
    ],
  },
  websiteMedia: {
    pathname: "/website/media",
    title: "Media Library",
    description: "Upload, tag, audit alt text, and curate authorised photography across products and Insights.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["media.read"] },
    capabilities: [
      "Centralise authorised product, supporting-content, and editorial media with mandatory alt text.",
      "Prevent removal of images actively referenced by live products or articles.",
    ],
  },
  websitePolicies: {
    pathname: "/website/policies",
    title: "Website Policies",
    description: "Draft, version, review, restore, and publish statutory Privacy, Terms, Shipping, and Refund policies.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["policies.read"] },
    capabilities: [
      "Edit draft versions cleanly, verify legal completeness checks (`isCompleteLegalText`), and set effective dates.",
      "Preserve immutable published policy history and automatic `WebsitePolicyAuditLog` records.",
    ],
  },
  websiteSeo: {
    pathname: "/website/seo",
    title: "SEO Settings",
    description: "Manage global metadata defaults, canonical domain verification, per-page SEO fields, and URL redirects.",
    plannedPhase: "Phase 11 (Admin Website & Marketing Management)",
    requirement: { permissions: ["seo.read"] },
    capabilities: [
      "Configure product, article, and corporate SEO titles, meta descriptions, social images, and search previews.",
      "Inspect legacy redirect mappings and sitemap inclusion eligibility.",
    ],
  },
  reports: {
    pathname: "/reports",
    title: "Reports",
    description: "Inspect aggregate sales, GST summary breakdowns, shipping weight distributions, and review metrics.",
    plannedPhase: "Phase 9 (Admin Sales Management)",
    requirement: { permissions: ["reports.read"] },
    capabilities: [
      "Generate GST-ready revenue, CGST/SGST/UTGST/IGST, and weight-based shipping reconciliation exports.",
      "Track aggregate conversion metrics without intrusive personal tracking.",
    ],
  },
  settingsGeneral: {
    pathname: "/settings/general",
    title: "General Settings",
    description: "Configure store identity, legal business details, grievance contact details, and preview flags.",
    plannedPhase: "Phase 7C / Phase 10 Configuration",
    requirement: { permissions: ["corporate.read"] },
    capabilities: [
      "Manage verified business display metadata, support hours, and policy grievance contacts.",
      "Inspect current environment safeguard status cleanly.",
    ],
  },
  settingsShipping: {
    pathname: "/settings/shipping",
    title: "Shipping",
    description: "Configure weight-based shipping slabs across inclusive whole-gram boundaries and audit range gaps.",
    plannedPhase: "Phase 9 / Phase 10 Operations",
    requirement: { permissions: ["shipping.read"] },
    capabilities: [
      "Create and validate contiguous weight slabs (0–499 g, 500–999 g, etc.) with exact INR slab rates.",
      "Detect overlapping bounds or missing weight gaps before activating commercial shipping.",
    ],
  },
  settingsTaxes: {
    pathname: "/settings/taxes",
    title: "Taxes",
    description: "Manage supplier GST state registration (`SUPPLIER_GST_STATE_CODE`) and default GST-inclusive tax rules.",
    plannedPhase: "Phase 8 / Phase 9 Commercial Setup",
    requirement: { permissions: ["tax.read"] },
    capabilities: [
      "Verify supplier origin state for automatic CGST/SGST, UTGST, or IGST determination.",
      "Audit SKU HSN code and GST rate completeness before enabling purchasing.",
    ],
  },
  settingsPayments: {
    pathname: "/settings/payments",
    title: "Payments",
    description: "Inspect Razorpay gateway configuration, webhook health, and verified trust-strip readiness.",
    plannedPhase: "Phase 10 (Payments, Shipping & Tracking)",
    requirement: { permissions: ["payments.read"] },
    capabilities: [
      "Verify live Razorpay merchant credentials and webhook signature validation status.",
      "Control verified online payment activation flags without storing raw card/UPI credentials.",
    ],
  },
  settingsNotifications: {
    pathname: "/settings/notifications",
    title: "Notifications",
    description: "Configure transactional order confirmation, cancellation decision, and admin enquiry alert templates.",
    plannedPhase: "Phase 10 (Payments, Shipping & Tracking)",
    requirement: { permissions: ["orders.update", "enquiries.manage"], match: "any" },
    capabilities: [
      "Configure SMTP/transactional email provider routing and alert recipients.",
      "Manage customer notification templates for order confirmation, dispatch, and cancellations.",
    ],
  },
  adminAdministrators: {
    pathname: "/administration/administrators",
    title: "Administrators",
    description: "Manage administrator accounts, invitation activations, account status controls, and session revocation.",
    plannedPhase: "Phase 7C (Core Dashboard & Account Ops)",
    requirement: { permissions: ["admin_accounts.read"] },
    capabilities: [
      "Inspect administrator statuses, MFA enrolment states, and active role assignments.",
      "Suspend, reactivate, or force-revoke active administrator sessions while protecting the final Super Admin.",
    ],
  },
  adminRoles: {
    pathname: "/administration/roles",
    title: "Roles & Permissions",
    description: "Inspect role definitions and manage least-privilege permission bindings across the 50-key catalogue.",
    plannedPhase: "Phase 7C (Core Dashboard & Account Ops)",
    requirement: { permissions: ["roles.read"] },
    capabilities: [
      "Inspect `SUPER_ADMIN` and custom operational roles against the 50 granular permissions.",
      "Safely create operational roles for Catalogue, Sales, or Content managers.",
    ],
  },
  adminAuditLogs: {
    pathname: "/administration/audit-logs",
    title: "Audit Logs",
    description: "Review append-only authentication, RBAC denial, session revocation, and administrative change history.",
    plannedPhase: "Phase 7C (Core Dashboard & Account Ops)",
    requirement: { permissions: ["audit_logs.read"] },
    capabilities: [
      "Filter security events by administrator, outcome (`SUCCESS`, `FAILURE`, `DENIED`), event type, and date.",
      "Inspect correlation IDs and secret-redacted event metadata.",
    ],
  },
  adminSecurity: {
    pathname: "/administration/security",
    title: "Security",
    description: "Review authentication policy defaults (idle/absolute timeouts, lockout thresholds, MFA enforcement).",
    plannedPhase: "Phase 7C (Core Dashboard & Account Ops)",
    requirement: { permissions: ["admin_accounts.read", "audit_logs.read"], match: "any" },
    capabilities: [
      "Inspect active 30-minute idle timeout, 12-hour absolute lifetime, and 5-attempt lockout controls.",
      "Navigate directly to your personal MFA recovery codes via My Account.",
    ],
  },
} as const satisfies Record<string, AdminModuleDefinition>;

export type AdminModuleKey = keyof typeof adminModuleDefinitions;
