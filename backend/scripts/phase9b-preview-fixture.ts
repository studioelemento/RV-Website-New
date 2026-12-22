import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";

if (process.env.NODE_ENV === "production") {
  console.error("REFUSED: phase9b:preview-fixture is disabled in production.");
  process.exit(1);
}

const envPath = path.join(process.cwd(), ".env");
if (existsSync(envPath)) loadEnvFile(envPath);

import { getPrisma } from "@/db/client";
import { issueCreditNoteForInvoice, issueTaxInvoiceForOrder } from "@/services/admin/invoices";
import type { AdminProfileDto } from "@shared/admin";

const FIXTURE_ACTOR: { admin: AdminProfileDto } = {
  admin: {
    id: "fixture-admin-9b",
    email: "fixture9b@rvbrothers.invalid",
    fullName: "Phase 9B Fixture Seeder",
    status: "ACTIVE",
    mfaEnabled: true,
    mfaEnrolledAt: null,
    lastLoginAt: null,
    roles: [{ key: "SUPER_ADMIN", name: "Super Administrator" }],
    permissions: ["invoices.read", "invoices.issue", "customers.read", "customers.pii", "customers.consent", "reports.read", "reports.export"],
  },
};

async function seed() {
  const prisma = getPrisma();
  let tempAdminId: string | null = null;
  try {
    const tempAdmin = await prisma.adminUser.upsert({
      where: { email: FIXTURE_ACTOR.admin.email },
      create: {
        email: FIXTURE_ACTOR.admin.email,
        fullName: FIXTURE_ACTOR.admin.fullName,
        status: "ACTIVE",
        mfaEnabled: true,
        isPreviewFixture: true,
      },
      update: {},
    });
    tempAdminId = tempAdmin.id;
    const actor = {
      admin: { ...FIXTURE_ACTOR.admin, id: tempAdmin.id },
    };

    const orders = await prisma.order.findMany({
      where: { isPreviewFixtureOrder: true, paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } },
      include: { items: true },
      orderBy: { orderReference: "asc" },
    });
    if (orders.length === 0) {
      console.log("No Phase 9A fixture paid orders found. Run: npm run order:preview-fixture -- seed first.");
      return;
    }

    for (const o of orders) {
      // Seed marketing consent records on first two fixture contacts
      if (o.orderReference === "RVB-9A-DELV-003" || o.orderReference === "RVB-9A-CONF-001") {
        await prisma.marketingConsentRecord.upsert({
          where: { orderId: o.id },
          create: {
            email: o.customerEmail.toLowerCase(),
            fullName: o.customerName,
            consented: o.orderReference === "RVB-9A-DELV-003",
            source: "CHECKOUT",
            wordingVersion: "1.0-draft",
            wordingText: "I agree to receive optional promotional updates from RV Brothers (fixture sample).",
            orderId: o.id,
            consentedAt: o.orderReference === "RVB-9A-DELV-003" ? o.createdAt : null,
          },
          update: {},
        });
      }

      // Generate sample draft invoice for delivered/confirmed fixtures using isolated FX/I series
      if (o.orderReference === "RVB-9A-DELV-003" || o.orderReference === "RVB-9A-CONF-001") {
        const res = await issueTaxInvoiceForOrder({ orderId: o.id, notes: "Sample / Draft fixture invoice" }, actor, prisma);
        if (res.ok) {
          console.log(`Invoice ${res.invoice.documentNumber} (${res.idempotent ? "existing" : "created"}) for ${o.orderReference}`);
          if (o.orderReference === "RVB-9A-DELV-003" && res.invoice.creditNotes.length === 0 && res.invoice.items[0]) {
            const cnRes = await issueCreditNoteForInvoice(
              {
                invoiceId: res.invoice.id,
                kind: "GST_CREDIT_NOTE",
                reason: "Fixture sample partial return adjustment for damaged unit.",
                items: [{ invoiceItemId: res.invoice.items[0].id, quantity: 1 }],
              },
              actor,
              prisma,
            );
            if (cnRes.ok) {
              console.log(`Credit note ${cnRes.creditNote.documentNumber} created for ${res.invoice.documentNumber}`);
            }
          }
        }
      }
    }

    // Add one sample holiday only if none exist (clearly marked fixture)
    const holidayCount = await prisma.businessHoliday.count();
    if (holidayCount === 0) {
      await prisma.businessHoliday.create({
        data: {
          holidayDate: "2027-01-26",
          name: "Republic Day (Sample Fixture)",
          isActive: true,
          notes: "Fixture entry — verify and manage actual company holiday calendar before launch.",
          createdByEmail: FIXTURE_ACTOR.admin.email,
        },
      });
      console.log("Created sample holiday fixture for 2027-01-26.");
    }
  } finally {
    if (tempAdminId) {
      await prisma.adminAuditLog.deleteMany({ where: { adminUserId: tempAdminId } });
      await prisma.adminUser.deleteMany({ where: { id: tempAdminId } });
    }
    await prisma.$disconnect();
  }
}

async function clean() {
  const prisma = getPrisma();
  try {
    const cnDel = await prisma.creditNote.deleteMany({ where: { isPreviewFixture: true } });
    const invDel = await prisma.taxInvoice.deleteMany({ where: { isPreviewFixture: true } });
    const seqDel = await prisma.documentSequence.deleteMany({ where: { isPreviewFixture: true } });
    const holDel = await prisma.businessHoliday.deleteMany({ where: { name: { contains: "(Sample Fixture)" } } });
    const conDel = await prisma.marketingConsentRecord.deleteMany({
      where: { wordingText: { contains: "(fixture sample)" } },
    });
    console.log(
      `Cleaned Phase 9B fixtures: creditNotes=${cnDel.count}, invoices=${invDel.count}, sequences=${seqDel.count}, holidays=${holDel.count}, consents=${conDel.count}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const cmd = process.argv[2];
if (cmd === "seed") {
  void seed();
} else if (cmd === "clean") {
  void clean();
} else {
  console.error("Usage: npm run phase9b:preview-fixture -- seed|clean");
  process.exit(1);
}
