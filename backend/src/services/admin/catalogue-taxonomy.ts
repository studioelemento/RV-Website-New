import "server-only";
import {
  isValidCatalogueSlug,
  normalizeCatalogueSlug,
  type AdminBrandDto,
  type AdminCatalogueAttributeDto,
  type AdminCategoryDto,
  type AdminMediaSourceType,
} from "@shared/admin-catalogue";
import { getPrisma } from "@/db/client";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { resolveCatalogueMediaUrl } from "@/services/catalogue/media";

type ActorContext = {
  adminUserId: string;
  actorEmail: string;
  correlationId: string;
};

type ServiceError = { ok: false; status: number; code: string; message: string };

async function checkCategoryCycle(
  categoryId: string | null,
  targetParentId: string | null,
  db: PrismaClient,
): Promise<boolean> {
  if (!targetParentId) return false;
  if (categoryId && targetParentId === categoryId) return true;

  let cursor: string | null = targetParentId;
  const visited = new Set<string>(categoryId ? [categoryId] : []);
  let depth = 0;

  while (cursor && depth < 32) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    const parent: { parentId: string | null } | null = await db.category.findUnique({
      where: { id: cursor },
      select: { parentId: true },
    });
    if (!parent) break;
    cursor = parent.parentId;
    depth += 1;
  }
  return depth >= 32;
}

export async function listAdminCategories(
  options: { search?: string; includeArchived?: boolean } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminCategoryDto[]> {
  const q = options.search?.trim().replace(/[\\%_]/g, "\\$&");
  const rows = await db.category.findMany({
    where: {
      ...(options.includeArchived ? {} : { isActive: true }),
      ...(q ? { OR: [{ name: { contains: q } }, { slug: { contains: q } }] } : {}),
    },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    include: {
      parent: { select: { id: true, name: true } },
      _count: { select: { products: true, children: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? "",
    parentId: row.parentId,
    parentName: row.parent?.name ?? null,
    displayOrder: row.displayOrder,
    isActive: row.isActive,
    productCount: row._count.products,
    childCount: row._count.children,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function saveAdminCategory(
  id: string | null,
  input: {
    name: string;
    slug?: string;
    description?: string;
    parentId?: string | null;
    displayOrder?: number;
    isActive?: boolean;
  },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; category: AdminCategoryDto } | ServiceError> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    return { ok: false, status: 422, code: "INVALID_CATEGORY_NAME", message: "Category name must be 2–120 characters." };
  }
  const slug = normalizeCatalogueSlug(input.slug?.trim() || name);
  if (!isValidCatalogueSlug(slug) || slug.length > 120) {
    return { ok: false, status: 422, code: "INVALID_CATEGORY_SLUG", message: "Invalid category slug format." };
  }
  const displayOrder = Number.isInteger(input.displayOrder) && (input.displayOrder ?? 0) >= 0 ? Number(input.displayOrder) : 0;
  const parentId = input.parentId?.trim() || null;

  if (parentId) {
    const parentExists = await db.category.findUnique({ where: { id: parentId }, select: { id: true } });
    if (!parentExists) {
      return { ok: false, status: 422, code: "PARENT_NOT_FOUND", message: "Selected parent category does not exist." };
    }
    const cycle = await checkCategoryCycle(id, parentId, db);
    if (cycle) {
      return { ok: false, status: 422, code: "CATEGORY_CYCLE", message: "Parent assignment would create a category hierarchy cycle." };
    }
  }

  const slugOwner = await db.category.findUnique({ where: { slug }, select: { id: true } });
  if (slugOwner && slugOwner.id !== id) {
    return { ok: false, status: 409, code: "DUPLICATE_CATEGORY_SLUG", message: `Category slug "${slug}" is already in use.` };
  }

  const data: Prisma.CategoryUncheckedCreateInput = {
    name,
    slug,
    description: input.description?.trim() || null,
    parentId,
    displayOrder,
    isActive: input.isActive ?? true,
  };

  const saved = id
    ? await db.category.update({
        where: { id },
        data,
        include: { parent: { select: { id: true, name: true } }, _count: { select: { products: true, children: true } } },
      })
    : await db.category.create({
        data,
        include: { parent: { select: { id: true, name: true } }, _count: { select: { products: true, children: true } } },
      });

  await recordAdminAuditEvent({
    adminUserId: actor.adminUserId,
    actorEmail: actor.actorEmail,
    eventType: id ? "CATALOGUE_CATEGORY_UPDATED" : "CATALOGUE_CATEGORY_CREATED",
    targetType: "Category",
    targetRef: saved.id,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { name: saved.name, slug: saved.slug, isActive: saved.isActive },
  });

  return {
    ok: true,
    category: {
      id: saved.id,
      name: saved.name,
      slug: saved.slug,
      description: saved.description ?? "",
      parentId: saved.parentId,
      parentName: saved.parent?.name ?? null,
      displayOrder: saved.displayOrder,
      isActive: saved.isActive,
      productCount: saved._count.products,
      childCount: saved._count.children,
      updatedAt: saved.updatedAt.toISOString(),
    },
  };
}

export async function archiveOrRestoreCategory(
  id: string,
  action: "archive" | "restore",
  actor: ActorContext,
  reassignToCategoryId?: string | null,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const existing = await db.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true, children: true } } },
  });
  if (!existing) {
    return { ok: false, status: 404, code: "CATEGORY_NOT_FOUND", message: "Category not found." };
  }
  if (action === "archive" && existing.slug === "fmcg") {
    return { ok: false, status: 409, code: "CORE_CATEGORY_PROTECTED", message: "The core FMCG category cannot be archived." };
  }

  if (action === "archive" && existing._count.children > 0) {
    const activeChildren = await db.category.count({ where: { parentId: id, isActive: true } });
    if (activeChildren > 0) {
      return { ok: false, status: 409, code: "CATEGORY_HAS_CHILDREN", message: "Archive or reassign active child categories first." };
    }
  }

  if (action === "archive" && reassignToCategoryId && reassignToCategoryId !== id) {
    const target = await db.category.findUnique({ where: { id: reassignToCategoryId, isActive: true }, select: { id: true } });
    if (!target) {
      return { ok: false, status: 422, code: "INVALID_REASSIGN_TARGET", message: "Reassignment target category must exist and be active." };
    }
    await db.$transaction(async (tx) => {
      const links = await tx.productCategory.findMany({ where: { categoryId: id }, select: { productId: true } });
      for (const link of links) {
        await tx.productCategory.upsert({
          where: { productId_categoryId: { productId: link.productId, categoryId: target.id } },
          update: {},
          create: { productId: link.productId, categoryId: target.id },
        });
      }
      await tx.productCategory.deleteMany({ where: { categoryId: id } });
      await tx.category.update({ where: { id }, data: { isActive: false } });
    });
  } else {
    await db.category.update({ where: { id }, data: { isActive: action === "restore" } });
  }

  await recordAdminAuditEvent({
    adminUserId: actor.adminUserId,
    actorEmail: actor.actorEmail,
    eventType: action === "archive" ? "CATALOGUE_CATEGORY_ARCHIVED" : "CATALOGUE_CATEGORY_RESTORED",
    targetType: "Category",
    targetRef: id,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { slug: existing.slug, reassignedTo: reassignToCategoryId ?? null },
  });

  return { ok: true };
}

export async function listAdminBrands(
  options: { search?: string; includeArchived?: boolean } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminBrandDto[]> {
  const q = options.search?.trim().replace(/[\\%_]/g, "\\$&");
  const rows = await db.brand.findMany({
    where: {
      slug: { not: "preview-fixture-catalogue" },
      ...(options.includeArchived ? {} : { isActive: true }),
      ...(q ? { OR: [{ name: { contains: q } }, { slug: { contains: q } }] } : {}),
    },
    orderBy: [{ name: "asc" }],
    include: { _count: { select: { products: true } } },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? "",
    logoSource: (row.logoSource as AdminMediaSourceType | null) ?? null,
    logoKey: row.logoKey ?? null,
    logoUrl: row.logoSource && row.logoKey ? resolveCatalogueMediaUrl(row.logoSource, row.logoKey) : null,
    logoAlt: row.logoAlt ?? "",
    isActive: row.isActive,
    productCount: row._count.products,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function saveAdminBrand(
  id: string | null,
  input: {
    name: string;
    slug?: string;
    description?: string;
    logoSource?: AdminMediaSourceType | null;
    logoKey?: string | null;
    logoAlt?: string;
    isActive?: boolean;
  },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; brand: AdminBrandDto } | ServiceError> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    return { ok: false, status: 422, code: "INVALID_BRAND_NAME", message: "Brand name must be 2–120 characters." };
  }
  const slug = normalizeCatalogueSlug(input.slug?.trim() || name);
  if (!isValidCatalogueSlug(slug) || slug.length > 120) {
    return { ok: false, status: 422, code: "INVALID_BRAND_SLUG", message: "Invalid brand slug format." };
  }
  if (slug === "preview-fixture-catalogue") {
    return { ok: false, status: 403, code: "RESERVED_SLUG", message: "This brand slug is reserved for development fixtures." };
  }

  const slugOwner = await db.brand.findUnique({ where: { slug }, select: { id: true } });
  if (slugOwner && slugOwner.id !== id) {
    return { ok: false, status: 409, code: "DUPLICATE_BRAND_SLUG", message: `Brand slug "${slug}" is already in use.` };
  }

  let logoSource: AdminMediaSourceType | null = input.logoSource ?? null;
  let logoKey: string | null = input.logoKey?.trim() || null;
  if (logoKey && !logoSource) {
    logoSource = logoKey.startsWith("/") ? "WEBSITE_PUBLIC" : "BACKEND_MEDIA";
  }
  if (logoSource && logoKey) {
    if (!resolveCatalogueMediaUrl(logoSource, logoKey)) {
      return { ok: false, status: 422, code: "INVALID_BRAND_LOGO", message: "Invalid brand logo media reference." };
    }
  } else {
    logoSource = null;
    logoKey = null;
  }

  const saved = id
    ? await db.brand.update({
        where: { id },
        data: {
          name,
          slug,
          description: input.description?.trim() || null,
          logoSource,
          logoKey,
          logoAlt: input.logoAlt?.trim() || null,
          isActive: input.isActive ?? true,
        },
        include: { _count: { select: { products: true } } },
      })
    : await db.brand.create({
        data: {
          name,
          slug,
          description: input.description?.trim() || null,
          logoSource,
          logoKey,
          logoAlt: input.logoAlt?.trim() || null,
          isActive: input.isActive ?? true,
        },
        include: { _count: { select: { products: true } } },
      });

  await recordAdminAuditEvent({
    adminUserId: actor.adminUserId,
    actorEmail: actor.actorEmail,
    eventType: id ? "CATALOGUE_BRAND_UPDATED" : "CATALOGUE_BRAND_CREATED",
    targetType: "Brand",
    targetRef: saved.id,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { name: saved.name, slug: saved.slug, isActive: saved.isActive },
  });

  return {
    ok: true,
    brand: {
      id: saved.id,
      name: saved.name,
      slug: saved.slug,
      description: saved.description ?? "",
      logoSource: (saved.logoSource as AdminMediaSourceType | null) ?? null,
      logoKey: saved.logoKey ?? null,
      logoUrl: saved.logoSource && saved.logoKey ? resolveCatalogueMediaUrl(saved.logoSource, saved.logoKey) : null,
      logoAlt: saved.logoAlt ?? "",
      isActive: saved.isActive,
      productCount: saved._count.products,
      updatedAt: saved.updatedAt.toISOString(),
    },
  };
}

export async function archiveOrRestoreBrand(
  id: string,
  action: "archive" | "restore",
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true } | ServiceError> {
  const existing = await db.brand.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
  if (!existing) {
    return { ok: false, status: 404, code: "BRAND_NOT_FOUND", message: "Brand not found." };
  }
  if (action === "archive") {
    const activePublished = await db.product.count({
      where: { brandId: id, publication: "PUBLISHED" },
    });
    if (activePublished > 0) {
      return {
        ok: false,
        status: 409,
        code: "BRAND_IN_USE",
        message: `Cannot archive brand "${existing.name}" while ${activePublished} published product(s) reference it.`,
      };
    }
  }

  await db.brand.update({ where: { id }, data: { isActive: action === "restore" } });
  await recordAdminAuditEvent({
    adminUserId: actor.adminUserId,
    actorEmail: actor.actorEmail,
    eventType: action === "archive" ? "CATALOGUE_BRAND_ARCHIVED" : "CATALOGUE_BRAND_RESTORED",
    targetType: "Brand",
    targetRef: id,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { slug: existing.slug },
  });
  return { ok: true };
}

export async function ensureAttributesSyncedFromProducts(db: PrismaClient = getPrisma()) {
  const existingAttrs = await db.productAttribute.findMany({
    where: { product: { brand: { slug: { not: "preview-fixture-catalogue" } } } },
    include: { values: { orderBy: { position: "asc" } } },
    orderBy: [{ position: "asc" }],
  });

  for (const prodAttr of existingAttrs) {
    const attrSlug = normalizeCatalogueSlug(prodAttr.key || prodAttr.name);
    if (!attrSlug) continue;
    const catAttr = await db.catalogueAttribute.upsert({
      where: { slug: attrSlug },
      update: {},
      create: {
        name: prodAttr.name,
        slug: attrSlug,
        displayOrder: prodAttr.position,
        isActive: true,
      },
    });
    for (const val of prodAttr.values) {
      const valSlug = normalizeCatalogueSlug(val.key || val.label);
      if (!valSlug) continue;
      await db.catalogueAttributeValue.upsert({
        where: { attributeId_slug: { attributeId: catAttr.id, slug: valSlug } },
        update: {},
        create: {
          attributeId: catAttr.id,
          label: val.label,
          slug: valSlug,
          position: val.position,
          isActive: true,
        },
      });
    }
  }
}

export async function listAdminAttributes(
  options: { includeArchived?: boolean } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminCatalogueAttributeDto[]> {
  await ensureAttributesSyncedFromProducts(db);

  const [attrs, usageRows] = await Promise.all([
    db.catalogueAttribute.findMany({
      where: options.includeArchived ? {} : { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      include: {
        values: {
          orderBy: [{ position: "asc" }, { label: "asc" }],
        },
      },
    }),
    db.variantAttributeValue.findMany({
      select: {
        productId: true,
        value: {
          select: {
            key: true,
            attribute: { select: { key: true } },
          },
        },
      },
    }),
  ]);

  const attrProductUsage = new Map<string, Set<string>>();
  const valueUsageCount = new Map<string, number>();

  for (const u of usageRows) {
    const aKey = u.value.attribute.key.toLowerCase();
    const vKey = u.value.key.toLowerCase();
    const pSet = attrProductUsage.get(aKey) ?? new Set<string>();
    pSet.add(u.productId);
    attrProductUsage.set(aKey, pSet);
    valueUsageCount.set(`${aKey}::${vKey}`, (valueUsageCount.get(`${aKey}::${vKey}`) ?? 0) + 1);
  }

  return attrs.map((attr) => ({
    id: attr.id,
    name: attr.name,
    slug: attr.slug,
    isActive: attr.isActive,
    displayOrder: attr.displayOrder,
    inUseProductCount: attrProductUsage.get(attr.slug.toLowerCase())?.size ?? 0,
    values: attr.values.map((val) => ({
      id: val.id,
      label: val.label,
      slug: val.slug,
      position: val.position,
      isActive: val.isActive,
      inUseCount: valueUsageCount.get(`${attr.slug.toLowerCase()}::${val.slug.toLowerCase()}`) ?? 0,
    })),
    updatedAt: attr.updatedAt.toISOString(),
  }));
}

export async function saveAdminAttribute(
  id: string | null,
  input: {
    name: string;
    slug?: string;
    displayOrder?: number;
    isActive?: boolean;
    values: { id?: string; label: string; slug?: string; isActive?: boolean }[];
  },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; attribute: AdminCatalogueAttributeDto } | ServiceError> {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 100) {
    return { ok: false, status: 422, code: "INVALID_ATTRIBUTE_NAME", message: "Attribute name must be 2–100 characters." };
  }
  const slug = normalizeCatalogueSlug(input.slug?.trim() || name);
  if (!isValidCatalogueSlug(slug) || slug.length > 100) {
    return { ok: false, status: 422, code: "INVALID_ATTRIBUTE_SLUG", message: "Invalid attribute slug format." };
  }
  if (!Array.isArray(input.values) || input.values.length === 0) {
    return { ok: false, status: 422, code: "ATTRIBUTE_VALUES_REQUIRED", message: "Include at least one attribute value." };
  }

  const normalizedValues: { id?: string; label: string; slug: string; position: number; isActive: boolean }[] = [];
  const seenValSlugs = new Set<string>();

  for (let i = 0; i < input.values.length; i += 1) {
    const raw = input.values[i];
    const label = raw.label.trim();
    if (!label || label.length > 120) {
      return { ok: false, status: 422, code: "INVALID_VALUE_LABEL", message: "Each attribute value label must be 1–120 characters." };
    }
    const vSlug = normalizeCatalogueSlug(raw.slug?.trim() || label);
    if (!vSlug || vSlug.length > 100) {
      return { ok: false, status: 422, code: "INVALID_VALUE_SLUG", message: `Invalid value slug for "${label}".` };
    }
    if (seenValSlugs.has(vSlug)) {
      return { ok: false, status: 422, code: "DUPLICATE_VALUE_SLUG", message: `Duplicate option value "${vSlug}" within attribute.` };
    }
    seenValSlugs.add(vSlug);
    normalizedValues.push({
      id: raw.id,
      label,
      slug: vSlug,
      position: i,
      isActive: raw.isActive ?? true,
    });
  }

  const slugOwner = await db.catalogueAttribute.findUnique({ where: { slug }, select: { id: true } });
  if (slugOwner && slugOwner.id !== id) {
    return { ok: false, status: 409, code: "DUPLICATE_ATTRIBUTE_SLUG", message: `Attribute slug "${slug}" already exists.` };
  }

  if (id) {
    const existing = await db.catalogueAttribute.findUnique({
      where: { id },
      include: { values: true },
    });
    if (!existing) {
      return { ok: false, status: 404, code: "ATTRIBUTE_NOT_FOUND", message: "Attribute not found." };
    }

    // Protect existing values used by any product variants from silent deletion or slug rewrite
    const usedValues = await db.variantAttributeValue.findMany({
      where: { value: { attribute: { key: existing.slug } } },
      select: { value: { select: { key: true } } },
    });
    const usedKeySet = new Set(usedValues.map((u) => u.value.key.toLowerCase()));

    for (const prevVal of existing.values) {
      const stillPresent = normalizedValues.find((v) => v.id === prevVal.id || v.slug === prevVal.slug);
      if (!stillPresent && usedKeySet.has(prevVal.slug.toLowerCase())) {
        return {
          ok: false,
          status: 409,
          code: "ATTRIBUTE_VALUE_IN_USE",
          message: `Cannot remove option value "${prevVal.label}" because it is referenced by existing product variants. Archive it instead.`,
        };
      }
      if (stillPresent && stillPresent.slug !== prevVal.slug && usedKeySet.has(prevVal.slug.toLowerCase())) {
        return {
          ok: false,
          status: 409,
          code: "ATTRIBUTE_VALUE_IN_USE",
          message: `Cannot rename slug of referenced option value "${prevVal.label}".`,
        };
      }
    }
    if (existing.slug !== slug && usedKeySet.size > 0) {
      return {
        ok: false,
        status: 409,
        code: "ATTRIBUTE_IN_USE",
        message: "Cannot rename attribute slug while product variants reference it.",
      };
    }

    await db.$transaction(async (tx) => {
      await tx.catalogueAttribute.update({
        where: { id },
        data: {
          name,
          slug,
          displayOrder: input.displayOrder ?? existing.displayOrder,
          isActive: input.isActive ?? existing.isActive,
        },
      });
      await tx.catalogueAttributeValue.deleteMany({ where: { attributeId: id } });
      await tx.catalogueAttributeValue.createMany({
        data: normalizedValues.map((v) => ({
          attributeId: id,
          label: v.label,
          slug: v.slug,
          position: v.position,
          isActive: v.isActive,
        })),
      });
    });
  } else {
    await db.catalogueAttribute.create({
      data: {
        name,
        slug,
        displayOrder: input.displayOrder ?? 0,
        isActive: input.isActive ?? true,
        values: {
          create: normalizedValues.map((v) => ({
            label: v.label,
            slug: v.slug,
            position: v.position,
            isActive: v.isActive,
          })),
        },
      },
    });
  }

  await recordAdminAuditEvent({
    adminUserId: actor.adminUserId,
    actorEmail: actor.actorEmail,
    eventType: id ? "CATALOGUE_ATTRIBUTE_UPDATED" : "CATALOGUE_ATTRIBUTE_CREATED",
    targetType: "CatalogueAttribute",
    targetRef: slug,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { name, slug, valueCount: normalizedValues.length },
  });

  const all = await listAdminAttributes({ includeArchived: true }, db);
  const found = all.find((a) => a.slug === slug);
  if (!found) {
    return { ok: false, status: 500, code: "ATTRIBUTE_LOAD_FAILED", message: "Saved attribute could not be reloaded." };
  }
  return { ok: true, attribute: found };
}
