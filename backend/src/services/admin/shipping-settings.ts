import "server-only";
import {
  isValidSafeHttpsUrl,
  type CourierPartnerDto,
  type ShippingPreviewResultDto,
  type ShippingSettingsOverviewDto,
  type ShippingSlabAdminDto,
} from "@shared/phase10b";
import type { AdminProfileDto } from "@shared/admin";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import {
  analyzeShippingWeightSlabs,
  validateShippingSlabWrite,
} from "@/services/commercial/shipping";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

export async function getShippingSettingsOverview(
  canManage: boolean,
  db: PrismaClient = getPrisma(),
): Promise<ShippingSettingsOverviewDto> {
  const [slabs, couriers, missingVariants] = await Promise.all([
    db.shippingWeightSlab.findMany({
      where: { isPreviewFixture: false },
      orderBy: [{ archivedAt: "asc" }, { minWeightGrams: "asc" }, { maxWeightGrams: "asc" }],
      include: { _count: { select: { orders: true } } },
    }),
    db.courierPartner.findMany({
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    }),
    db.productVariant.findMany({
      where: {
        isActive: true,
        OR: [{ weightGrams: null }, { weightGrams: { lte: 0 } }],
        product: { publication: { in: ["PUBLISHED", "DRAFT"] } },
      },
      select: {
        id: true,
        sku: true,
        product: { select: { name: true, slug: true } },
      },
      take: 100,
    }),
  ]);

  const activeSlabs = slabs.filter((s) => s.isActive && !s.archivedAt);
  const diag = analyzeShippingWeightSlabs(activeSlabs);

  const slabDtos: ShippingSlabAdminDto[] = slabs.map((s) => ({
    id: s.id,
    label: s.label,
    minWeightGrams: s.minWeightGrams,
    maxWeightGrams: s.maxWeightGrams,
    chargeInr: s.chargeInr.toFixed(2),
    isActive: s.isActive,
    isPreviewFixture: s.isPreviewFixture,
    version: s.version,
    archivedAt: s.archivedAt ? s.archivedAt.toISOString() : null,
    orderCount: s._count.orders,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));

  return {
    slabs: slabDtos,
    overlaps: diag.overlaps,
    gaps: diag.gaps,
    missingWeightSkus: missingVariants.map((v) => ({
      variantId: v.id,
      sku: v.sku,
      productName: v.product.name,
      productSlug: v.product.slug,
    })),
    couriers: couriers.map((c) => ({
      id: c.id,
      name: c.name,
      trackingUrlTemplate: c.trackingUrlTemplate,
      websiteUrl: c.websiteUrl,
      supportPhone: c.supportPhone,
      isActive: c.isActive,
      displayOrder: c.displayOrder,
    })),
    canManage,
  };
}

export async function previewWeightBasedShippingCharge(
  weightGrams: number,
  db: PrismaClient = getPrisma(),
): Promise<ShippingPreviewResultDto> {
  if (!Number.isFinite(weightGrams) || weightGrams < 0) {
    return {
      weightGrams,
      matched: false,
      slab: null,
      chargeInr: null,
      message: "Enter a non-negative shipment weight in grams.",
    };
  }
  const activeSlabs = await db.shippingWeightSlab.findMany({
    where: { isActive: true, isPreviewFixture: false, archivedAt: null },
    orderBy: [{ minWeightGrams: "asc" }, { maxWeightGrams: "asc" }],
    include: { _count: { select: { orders: true } } },
  });
  const matching = activeSlabs.filter(
    (s) => weightGrams >= s.minWeightGrams && weightGrams <= s.maxWeightGrams,
  );
  if (matching.length > 1) {
    return {
      weightGrams,
      matched: false,
      slab: null,
      chargeInr: null,
      message: "Multiple active slabs overlap this weight. Resolve overlap conflicts first.",
    };
  }
  if (matching.length === 0) {
    return {
      weightGrams,
      matched: false,
      slab: null,
      chargeInr: null,
      message: `No active weight-based slab covers ${weightGrams} g.`,
    };
  }
  const m = matching[0];
  return {
    weightGrams,
    matched: true,
    slab: {
      id: m.id,
      label: m.label,
      minWeightGrams: m.minWeightGrams,
      maxWeightGrams: m.maxWeightGrams,
      chargeInr: m.chargeInr.toFixed(2),
      isActive: m.isActive,
      isPreviewFixture: m.isPreviewFixture,
      version: m.version,
      archivedAt: null,
      orderCount: m._count.orders,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    },
    chargeInr: m.chargeInr.toFixed(2),
    message: `Matched slab ${m.minWeightGrams}–${m.maxWeightGrams} g (₹${m.chargeInr.toFixed(2)}). Exclusively weight-based.`,
  };
}

export async function saveShippingWeightSlab(
  input: {
    id?: string;
    label?: string | null;
    minWeightGrams: number;
    maxWeightGrams: number;
    chargeInr: number | string;
    isActive: boolean;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; overview: ShippingSettingsOverviewDto } | ServiceError> {
  const chargeNum = Number(input.chargeInr);
  if (!Number.isFinite(chargeNum) || chargeNum < 0) {
    return { ok: false, status: 422, code: "INVALID_SLAB_CHARGE", message: "Shipping charge must be zero or positive." };
  }
  const chargeDecimal = new Prisma.Decimal(chargeNum.toFixed(2));
  const check = await validateShippingSlabWrite(
    {
      id: input.id,
      minWeightGrams: Math.round(input.minWeightGrams),
      maxWeightGrams: Math.round(input.maxWeightGrams),
      chargeInr: chargeDecimal,
      isActive: input.isActive,
      isPreviewFixture: false,
    },
    db,
  );
  if (!check.ok) {
    return { ok: false, status: 422, code: check.code, message: check.message };
  }

  if (input.id) {
    const existing = await db.shippingWeightSlab.findUnique({ where: { id: input.id } });
    if (!existing) {
      return { ok: false, status: 404, code: "SLAB_NOT_FOUND", message: "Shipping weight slab not found." };
    }
    await db.shippingWeightSlab.update({
      where: { id: input.id },
      data: {
        label: input.label?.trim().slice(0, 120) || null,
        minWeightGrams: Math.round(input.minWeightGrams),
        maxWeightGrams: Math.round(input.maxWeightGrams),
        chargeInr: chargeDecimal,
        isActive: input.isActive,
        archivedAt: null,
        version: { increment: 1 },
      },
    });
  } else {
    await db.shippingWeightSlab.create({
      data: {
        label: input.label?.trim().slice(0, 120) || null,
        minWeightGrams: Math.round(input.minWeightGrams),
        maxWeightGrams: Math.round(input.maxWeightGrams),
        chargeInr: chargeDecimal,
        isActive: input.isActive,
        isPreviewFixture: false,
        version: 1,
      },
    });
  }

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: input.id ? "SHIPPING_SLAB_UPDATED" : "SHIPPING_SLAB_CREATED",
      targetType: "ShippingWeightSlab",
      targetRef: input.id ?? `${input.minWeightGrams}-${input.maxWeightGrams}g`,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        minWeightGrams: Math.round(input.minWeightGrams),
        maxWeightGrams: Math.round(input.maxWeightGrams),
        chargeInr: chargeDecimal.toFixed(2),
        isActive: input.isActive,
      },
    },
    db,
  );

  return { ok: true, overview: await getShippingSettingsOverview(true, db) };
}

export async function archiveShippingWeightSlab(
  id: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; overview: ShippingSettingsOverviewDto } | ServiceError> {
  const existing = await db.shippingWeightSlab.findUnique({ where: { id } });
  if (!existing) {
    return { ok: false, status: 404, code: "SLAB_NOT_FOUND", message: "Shipping slab not found." };
  }
  await db.shippingWeightSlab.update({
    where: { id },
    data: { isActive: false, archivedAt: new Date() },
  });
  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "SHIPPING_SLAB_ARCHIVED",
      targetType: "ShippingWeightSlab",
      targetRef: id,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );
  return { ok: true, overview: await getShippingSettingsOverview(true, db) };
}

export async function saveCourierPartner(
  input: {
    id?: string;
    name: string;
    trackingUrlTemplate?: string | null;
    websiteUrl?: string | null;
    supportPhone?: string | null;
    isActive: boolean;
    displayOrder?: number;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; courier: CourierPartnerDto; overview: ShippingSettingsOverviewDto } | ServiceError> {
  const name = input.name.trim().slice(0, 120);
  if (name.length < 2) {
    return { ok: false, status: 422, code: "INVALID_COURIER_NAME", message: "Courier name must be at least 2 characters." };
  }
  if (!isValidSafeHttpsUrl(input.trackingUrlTemplate)) {
    return { ok: false, status: 422, code: "INVALID_TRACKING_URL", message: "Tracking URL template must use https://." };
  }
  if (!isValidSafeHttpsUrl(input.websiteUrl)) {
    return { ok: false, status: 422, code: "INVALID_WEBSITE_URL", message: "Website URL must use https://." };
  }

  let row;
  if (input.id) {
    row = await db.courierPartner.update({
      where: { id: input.id },
      data: {
        name,
        trackingUrlTemplate: input.trackingUrlTemplate?.trim() || null,
        websiteUrl: input.websiteUrl?.trim() || null,
        supportPhone: input.supportPhone?.trim().slice(0, 40) || null,
        isActive: input.isActive,
        displayOrder: Number.isInteger(input.displayOrder) ? input.displayOrder! : 0,
      },
    });
  } else {
    row = await db.courierPartner.create({
      data: {
        name,
        trackingUrlTemplate: input.trackingUrlTemplate?.trim() || null,
        websiteUrl: input.websiteUrl?.trim() || null,
        supportPhone: input.supportPhone?.trim().slice(0, 40) || null,
        isActive: input.isActive,
        displayOrder: Number.isInteger(input.displayOrder) ? input.displayOrder! : 0,
      },
    });
  }

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: input.id ? "COURIER_PARTNER_UPDATED" : "COURIER_PARTNER_CREATED",
      targetType: "CourierPartner",
      targetRef: row.name,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );

  return {
    ok: true,
    courier: {
      id: row.id,
      name: row.name,
      trackingUrlTemplate: row.trackingUrlTemplate,
      websiteUrl: row.websiteUrl,
      supportPhone: row.supportPhone,
      isActive: row.isActive,
      displayOrder: row.displayOrder,
    },
    overview: await getShippingSettingsOverview(true, db),
  };
}
