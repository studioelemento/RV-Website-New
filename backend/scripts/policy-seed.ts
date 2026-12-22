import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { sanitizeArticleRichTextHtml } from "@shared/article-rich-text";
import type { PolicyType } from "@shared/policies";
import { getPrisma } from "../src/db/client";

type PolicySeedItem = {
  policyType: PolicyType;
  slug: string;
  title: string;
  summary: string;
  seoTitle: string;
  seoDescription: string;
  contentHtml: string;
};

const POLICY_SEEDS: PolicySeedItem[] = [
  {
    policyType: "PRIVACY_POLICY",
    slug: "privacy-policy",
    title: "Privacy Policy",
    summary:
      "How RV Brothers Business Consortium collects, uses, retains, and safeguards personal information across enquiries, guest checkout, product reviews, and editorial content.",
    seoTitle: "Privacy Policy | RV Brothers Business Consortium",
    seoDescription:
      "Learn how RV Brothers Business Consortium handles personal data, essential cookies, optional marketing consent, retention, and privacy grievances.",
    contentHtml: `
      <h2>1. Website Operator Identity</h2>
      <p>This website is operated by <strong>RV Brothers Business Consortium</strong>, Karakkamandapam, Trivandrum, Kerala, India. Formal legal entity registration details, designated Grievance Officer credentials, and final statutory disclosures are subject to owner and legal verification prior to live production launch.</p>

      <h2>2. Personal Information We Collect</h2>
      <ul>
        <li><strong>Business Enquiries:</strong> Full name, optional organisation name, email address, normalised mobile number, enquiry category, subject, message, source page, and privacy acknowledgement timestamp.</li>
        <li><strong>Guest Checkout &amp; Orders:</strong> Full name, email address, mobile number, delivery address, billing address, optional business legal name and GSTIN for B2B GST invoices, and policy acknowledgement records. RV Brothers does not require customer account registration.</li>
        <li><strong>Product Reviews:</strong> Public display name, star rating, optional title, plain-text review body, and a <strong>private email address</strong> (never displayed publicly and never used to claim verified-purchase status).</li>
      </ul>

      <h2>3. Purposes of Processing</h2>
      <p>Personal information is processed solely to respond to business enquiries, prepare and fulfil guest orders, issue tax invoices, moderate product reviews, prevent automated spam, and meet statutory accounting and consumer-protection obligations.</p>

      <h2>4. Payments, Spam Prevention &amp; Service Providers</h2>
      <ul>
        <li><strong>Payments (Future Live Activation):</strong> When live online payments are activated, transactions will be processed through Razorpay. RV Brothers never directly stores card numbers, CVV, UPI PINs, or net-banking credentials.</li>
        <li><strong>Spam &amp; Bot Protection:</strong> Public review submissions use Cloudflare Turnstile verification to prevent automated abuse.</li>
        <li><strong>Delivery, Hosting &amp; Communications:</strong> Order fulfilment and transactional communications rely on authorised delivery partners and hosting/email infrastructure strictly as required to deliver requested services.</li>
      </ul>

      <h2>5. Essential Cookies &amp; Guest Sessions</h2>
      <p>This platform uses strictly essential, host-only <code>HttpOnly</code> session cookies to operate guest shopping without accounts:</p>
      <table>
        <thead><tr><th>Cookie / Session</th><th>Purpose</th><th>Configured Lifetime</th></tr></thead>
        <tbody>
          <tr><td>Guest Shopping Cart (<code>rvb_cart_session</code>)</td><td>Preserves selected items across refreshes and browser restarts</td><td>30 days</td></tr>
          <tr><td>Direct Buy Now Intent (<code>rvb_buy_now_session</code>)</td><td>Maintains isolated single-SKU direct checkout selection</td><td>24 hours</td></tr>
          <tr><td>Guest Order Access (<code>rvb_order_session</code>)</td><td>Protects guest order status and cancellation-request views</td><td>Session / order access</td></tr>
        </tbody>
      </table>
      <p>Non-essential advertising or behavioural tracking cookies are not enabled.</p>

      <h2>6. Optional Analytics &amp; Marketing Consent</h2>
      <p>Optional marketing communication consent is presented as a separate, unchecked-by-default choice at checkout. Marketing consent is never required to place an order and remains independent of transactional order updates.</p>

      <h2 id="third-party-embeds">7. Third-Party Article Video Embeds</h2>
      <p>Editorial Insights articles may include embedded videos from YouTube (privacy-enhanced <code>youtube-nocookie.com</code>) or Vimeo (<code>player.vimeo.com</code>). Videos use a click-to-load container so external third-party connections are initiated only when you choose to play the video.</p>

      <h2>8. Data Retention &amp; Deletion</h2>
      <ul>
        <li><strong>Abandoned Checkout Drafts:</strong> Personal checkout draft details expire after 24 hours and are automatically scrubbed by scheduled maintenance cleanup.</li>
        <li><strong>Closed Business Enquiries:</strong> Resolved or closed business enquiries are retained for <strong>24 months</strong> from resolution/closure and then anonymized, subject to any active legal hold or statutory obligation.</li>
        <li><strong>Completed Orders &amp; Invoices:</strong> Completed order and tax records are retained for statutory accounting and legal compliance periods and are never deleted by abandoned-checkout cleanup rules.</li>
      </ul>

      <h2>9. Security Safeguards</h2>
      <p>We apply server-side input validation, hashed session tokens, parameterized database queries, strict origin checks, rate limiting, and XSS-safe rich-text sanitisation.</p>

      <h2>10. Your Rights &amp; Withdrawal of Consent</h2>
      <p>Subject to applicable Indian law (including the Digital Personal Data Protection Act, 2023 as commenced), you may request access, correction, erasure where eligible, or withdrawal of optional marketing consent by contacting us via our <a href="/contact">Contact page</a>.</p>

      <h2>11. Privacy Contact &amp; Grievance Mechanism</h2>
      <p>Privacy queries and consumer grievances are acknowledged within <strong>24 hours</strong> and handled within applicable statutory deadlines. Reach us at <a href="mailto:services.rvgroup@gmail.com">services.rvgroup@gmail.com</a> or through <a href="/contact">/contact</a>.</p>

      <h2>12. Policy Amendments</h2>
      <p>Material updates are published as versioned updates with recorded effective dates. Where a policy changes during an active checkout, you will be asked to review and acknowledge the updated version before proceeding.</p>
    `,
  },
  {
    policyType: "TERMS_AND_CONDITIONS",
    slug: "terms-and-conditions",
    title: "Terms & Conditions",
    summary:
      "Terms governing use of the RV Brothers Business Consortium website, corporate enquiries, guest orders, pricing, reviews, and editorial content.",
    seoTitle: "Terms & Conditions | RV Brothers Business Consortium",
    seoDescription:
      "Read the Terms & Conditions for using the RV Brothers Business Consortium website, guest checkout, pricing, reviews, and consumer grievance procedures.",
    contentHtml: `
      <h2>1. Website Ownership &amp; Lawful Use</h2>
      <p>This website is operated by <strong>RV Brothers Business Consortium</strong>. By accessing or using this website, you agree to use it only for lawful purposes and in accordance with applicable Indian laws.</p>

      <h2>2. Business Divisions &amp; Product Information</h2>
      <p>RV Brothers operates across Industrial Fasteners &amp; Bearings, Educational Toys, and FMCG &amp; Health Essentials. Industrial and educational lines are enquiry-oriented; eligible FMCG products are prepared for online guest ordering once commercial configuration is activated.</p>

      <h2>3. Availability, Pricing &amp; GST</h2>
      <ul>
        <li>All displayed product selling prices are <strong>inclusive of applicable GST</strong>.</li>
        <li>Prices, stock availability, and promotional coupons are validated authoritatively on the server at checkout and order creation.</li>
      </ul>

      <h2>4. Guest Checkout &amp; Order Acceptance</h2>
      <p>Orders may be placed as a guest without creating an account. Order preparation reserves stock temporarily during the payment window; an order is confirmed only upon verified payment completion when live payment processing is enabled.</p>

      <h2>5. Online Payments &amp; Discounts</h2>
      <p>Online payments are supported exclusively via Razorpay once live payment processing is activated. Cash on Delivery is not offered. Validated fixed-amount or percentage coupons apply only to eligible product totals and never alter shipment weight or weight-based shipping charges.</p>

      <h2>6. Shipping, Cancellations, Returns &amp; Refunds</h2>
      <p>Dispatch, delivery estimates, weight-based shipping, manual cancellation review, and return/refund terms are governed by our <a href="/shipping-policy">Shipping Policy</a> and <a href="/return-refund-policy">Cancellation, Returns &amp; Refund Policy</a>.</p>

      <h2>7. Product Reviews &amp; Moderation</h2>
      <p>Visitors may submit plain-text product reviews subject to moderation before publication. Submitting a review does not require or imply a verified purchase.</p>

      <h2>8. Intellectual Property &amp; Third-Party Links</h2>
      <p>All RV Brothers trademarks, product photography, and original editorial content remain the property of RV Brothers Business Consortium or respective brand owners. External links are provided for reference only.</p>

      <h2>9. Educational Content &amp; Health Disclaimers</h2>
      <p>Articles published in Insights are for general informational and educational purposes only and do not constitute medical, clinical, or professional engineering advice.</p>

      <h2>10. Statutory Consumer Rights &amp; Grievances</h2>
      <p>Nothing in these Terms limits or waives any mandatory rights available to consumers under the Consumer Protection Act, 2019 or applicable Indian rules. Consumer grievances are acknowledged within <strong>24 hours</strong> and resolved within statutory deadlines via <a href="/contact">Contact Us</a>.</p>

      <h2>11. Amendments</h2>
      <p>Updated versions of these Terms take effect from their published effective date and apply prospectively to new orders.</p>
    `,
  },
  {
    policyType: "SHIPPING_POLICY",
    slug: "shipping-policy",
    title: "Shipping & Delivery Policy",
    summary:
      "Dispatch timelines, estimated pan-India delivery windows, exclusively weight-based shipping charges, and shipment issue reporting.",
    seoTitle: "Shipping & Delivery Policy | RV Brothers Business Consortium",
    seoDescription:
      "Review RV Brothers dispatch timelines (1–2 business days), delivery estimates (3–7 business days), and exclusively weight-based shipping calculation.",
    contentHtml: `
      <h2>1. Serviceable Coverage Across India</h2>
      <p>Delivery is intended across India, subject to verified PIN-code serviceability by authorised fulfilment partners once live shipping integration is activated.</p>

      <h2>2. Dispatch &amp; Delivery Timelines</h2>
      <ul>
        <li><strong>Dispatch:</strong> Confirmed orders are dispatched within <strong>1–2 business days</strong>.</li>
        <li><strong>Estimated Delivery:</strong> Delivery typically takes <strong>3–7 business days after dispatch</strong>, depending on destination serviceability and carrier transit conditions.</li>
      </ul>

      <h2>3. Weight-Based Shipping Charges</h2>
      <p>Shipping charges are calculated <strong>exclusively from the combined shipment weight</strong> of all items in your order (SKU shipping weight multiplied by quantity) matched against active weight slabs.</p>
      <ul>
        <li>We do not charge location-based, state-based, distance-based, or courier-zone multipliers.</li>
        <li>Promotional free-shipping thresholds are not offered.</li>
        <li>Exact shipping charges are always disclosed in your Order Summary before you proceed to order placement.</li>
      </ul>

      <h2>4. Address Accuracy &amp; Tracking</h2>
      <p>Please ensure your delivery address, PIN code, and contact mobile number are accurate. Shipment tracking details will be shared once live fulfilment tracking integration is active.</p>

      <h2>5. Delays, Damaged, Missing or Incorrect Shipments</h2>
      <p>If an unexpected delay occurs, we will communicate updates using your order contact details. If your shipment arrives damaged, incomplete, or incorrect, please report it preferably within <strong>48 hours</strong> of delivery via <a href="/contact">Contact Us</a>. See our <a href="/return-refund-policy">Cancellation, Returns &amp; Refund Policy</a> for resolution details.</p>
    `,
  },
  {
    policyType: "RETURN_REFUND_POLICY",
    slug: "return-refund-policy",
    title: "Cancellation, Returns & Refund Policy",
    summary:
      "Manual pre-dispatch cancellation review, zero cancellation fees, FMCG return rules, 48-hour preferred reporting, and refund initiation timelines.",
    seoTitle: "Cancellation, Returns & Refund Policy | RV Brothers Business Consortium",
    seoDescription:
      "Read RV Brothers policies on pre-dispatch order cancellation review, FMCG return exceptions, 48-hour preferred issue reporting, and 5-business-day refund initiation.",
    contentHtml: `
      <h2>1. Order Cancellations Before Dispatch</h2>
      <ul>
        <li>Customers may submit a cancellation request for an eligible order before dispatch through their order status view or by contacting support.</li>
        <li>All cancellation requests undergo <strong>manual administrative review</strong>, subject to applicable statutory consumer rights.</li>
        <li><strong>No cancellation charges</strong> are levied by RV Brothers.</li>
      </ul>

      <h2>2. Voluntary Returns (FMCG &amp; Health Essentials)</h2>
      <p>Due to hygiene, safety, and quality-assurance considerations, <strong>voluntary change-of-mind returns are not permitted</strong> for FMCG and health essentials once delivered.</p>

      <h2>3. Statutory Exceptions — Damaged, Defective, Incorrect or Missing Items</h2>
      <p>Nothing in this policy restricts your mandatory statutory rights for products that are defective, damaged in transit, unsafe, expired, misrepresented, incorrect, or missing.</p>
      <ul>
        <li><strong>Preferred Reporting Window:</strong> Please report delivery issues preferably within <strong>48 hours</strong> of receipt. This preferred window helps us investigate promptly and is <strong>not</strong> an automatic rejection deadline where statutory rights apply.</li>
        <li><strong>Reasonable Evidence:</strong> Please share your order reference and clear photographs or a brief description of the issue. An unboxing video is <strong>not</strong> mandatory to submit a valid complaint.</li>
        <li><strong>Resolution:</strong> Validated cases are resolved via replacement or refund, as appropriate and subject to applicable consumer law.</li>
        <li><strong>Return Shipping:</strong> Where RV Brothers is responsible (such as damaged, defective, or incorrect items), return shipping is paid by RV Brothers.</li>
      </ul>

      <h2>4. Refund Initiation &amp; Processing Timelines</h2>
      <ul>
        <li>Once a cancellation or return refund is approved, RV Brothers initiates the refund within <strong>5 business days</strong> (or sooner where required by applicable law).</li>
        <li>Refunds are credited to the original payment method where appropriate.</li>
        <li>Actual credit reflection in your bank account, card statement, or UPI app depends on Razorpay and your issuing bank's settlement timelines after initiation.</li>
      </ul>

      <h2>5. Customer Support &amp; Grievances</h2>
      <p>All complaints and consumer grievances are acknowledged within <strong>24 hours</strong> and resolved within statutory deadlines. Contact us at <a href="mailto:services.rvgroup@gmail.com">services.rvgroup@gmail.com</a> or via <a href="/contact">/contact</a>.</p>
    `,
  },
];

async function main() {
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(
    url.protocol === "mysql:" && ["localhost", "127.0.0.1"].includes(url.hostname),
    "policy-seed only runs against local MySQL.",
  );

  const db = getPrisma();
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  try {
    for (const item of POLICY_SEEDS) {
      const sanitizedHtml = sanitizeArticleRichTextHtml(item.contentHtml);
      const existingPolicy = await db.websitePolicy.findUnique({
        where: { policyType: item.policyType },
        include: {
          versions: {
            orderBy: { versionNumber: "desc" },
          },
        },
      });

      if (!existingPolicy) {
        await db.$transaction(async (tx) => {
          const policy = await tx.websitePolicy.create({
            data: {
              policyType: item.policyType,
              slug: item.slug,
            },
          });
          const version = await tx.websitePolicyVersion.create({
            data: {
              policyId: policy.id,
              versionNumber: 1,
              versionCode: "v1.0-draft",
              status: "DRAFT",
              title: item.title,
              summary: item.summary,
              contentHtml: sanitizedHtml,
              changeSummary: "Initial Phase 6C draft seeded from owner-approved business configuration.",
              seoTitle: item.seoTitle,
              seoDescription: item.seoDescription,
              isCompleteLegalText: false,
              ownerEdited: false,
            },
          });
          await tx.websitePolicyAuditLog.create({
            data: {
              policyId: policy.id,
              versionId: version.id,
              action: "CREATED",
              actorLabel: "system:policy-seed",
              note: "Initial Phase 6C draft created (pending final legal & owner review).",
            },
          });
        });
        createdCount += 1;
        continue;
      }

      const hasPublished = existingPolicy.versions.some((v) => v.status === "PUBLISHED");
      const latestDraft = existingPolicy.versions.find((v) => v.status === "DRAFT");

      if (hasPublished || !latestDraft || latestDraft.ownerEdited) {
        skippedCount += 1;
        continue;
      }

      if (
        latestDraft.title === item.title
        && latestDraft.summary === item.summary
        && latestDraft.contentHtml === sanitizedHtml
      ) {
        skippedCount += 1;
        continue;
      }

      await db.$transaction(async (tx) => {
        await tx.websitePolicyVersion.update({
          where: { id: latestDraft.id },
          data: {
            title: item.title,
            summary: item.summary,
            contentHtml: sanitizedHtml,
            seoTitle: item.seoTitle,
            seoDescription: item.seoDescription,
          },
        });
        await tx.websitePolicyAuditLog.create({
          data: {
            policyId: existingPolicy.id,
            versionId: latestDraft.id,
            action: "DRAFT_UPDATED",
            actorLabel: "system:policy-seed",
            note: "Refreshed unedited initial draft.",
          },
        });
      });
      updatedCount += 1;
    }

    console.log(
      `policy:seed completed (created: ${createdCount}, updated: ${updatedCount}, skipped: ${skippedCount}).`,
    );
  } finally {
    await db.$disconnect();
  }
}

void main();
