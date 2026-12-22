import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import type { ArticleListQueryInput } from "@/validation/articles";

export function allowPreviewArticleFixtures(): boolean {
  return process.env.NODE_ENV !== "production";
}

export function buildPublicArticleWhere(
  now: Date,
  filters?: Partial<Pick<ArticleListQueryInput, "category" | "tag" | "business" | "featured" | "search">>,
  includeFixtures = allowPreviewArticleFixtures(),
): Prisma.ArticleWhereInput {
  const andClauses: Prisma.ArticleWhereInput[] = [
    { status: "PUBLISHED" },
    { OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }] },
    { OR: [{ publishedAt: null }, { publishedAt: { lte: now } }] },
    { category: { isActive: true } },
  ];

  if (!includeFixtures) {
    andClauses.push({ isPreviewFixture: false });
    andClauses.push({ category: { isPreviewFixture: false } });
  }

  if (filters?.category) {
    andClauses.push({ category: { slug: filters.category, isActive: true } });
  }
  if (filters?.tag) {
    andClauses.push({ tags: { some: { tag: { slug: filters.tag } } } });
  }
  if (filters?.business) {
    andClauses.push({ businessDivision: filters.business });
  }
  if (filters?.featured !== null && filters?.featured !== undefined) {
    andClauses.push({ isFeatured: filters.featured });
  }
  if (filters?.search) {
    const q = filters.search;
    andClauses.push({
      OR: [
        { title: { contains: q } },
        { excerpt: { contains: q } },
        { category: { name: { contains: q } } },
        { tags: { some: { tag: { name: { contains: q } } } } },
      ],
    });
  }

  return { AND: andClauses };
}

export const publicArticleSummaryInclude = {
  category: { select: { name: true, slug: true, isActive: true, isPreviewFixture: true } },
  author: {
    select: {
      displayName: true,
      slug: true,
      designation: true,
      bio: true,
      avatarSource: true,
      avatarKey: true,
      avatarAlt: true,
      isCompanyAttribution: true,
      isActive: true,
    },
  },
  featuredMedia: {
    select: { source: true, storageKey: true, alt: true, caption: true, width: true, height: true },
  },
  tags: {
    orderBy: { tag: { name: "asc" } },
    select: { tag: { select: { name: true, slug: true } } },
  },
} satisfies Prisma.ArticleInclude;

export const publicArticleDetailInclude = {
  ...publicArticleSummaryInclude,
  ogMedia: {
    select: { source: true, storageKey: true, alt: true, caption: true, width: true, height: true },
  },
  relatedProducts: {
    orderBy: { position: "asc" },
    include: {
      product: {
        select: {
          id: true,
          slug: true,
          name: true,
          publication: true,
          visibility: true,
          purchaseEnabled: true,
          hsnCode: true,
          gstRate: true,
          brand: { select: { name: true, isActive: true } },
          images: { orderBy: { position: "asc" }, take: 1, select: { source: true, storageKey: true, alt: true } },
          variants: {
            where: { isActive: true },
            select: {
              isActive: true,
              regularPrice: true,
              salePrice: true,
              saleStartsAt: true,
              saleEndsAt: true,
              manageStock: true,
              allowBackorders: true,
              stockQuantity: true,
              weightGrams: true,
              lengthMm: true,
              widthMm: true,
              heightMm: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ArticleInclude;

export type LoadedArticleSummary = Prisma.ArticleGetPayload<{ include: typeof publicArticleSummaryInclude }>;
export type LoadedArticleDetail = Prisma.ArticleGetPayload<{ include: typeof publicArticleDetailInclude }>;

export function findArticleDb() {
  return getPrisma();
}
