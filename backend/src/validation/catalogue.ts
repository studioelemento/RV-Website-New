export const productSorts = ["newest", "name-asc", "name-desc"] as const;
export const reviewSorts = ["newest", "oldest", "highest", "lowest"] as const;
export type ProductSort = typeof productSorts[number];
export type ReviewSort = typeof reviewSorts[number];

export function validSlug(value: string) {
  return value.length <= 160 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function knownParams(params: URLSearchParams, known: readonly string[]) {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key) || !known.includes(key)) return false;
    seen.add(key);
  }
  return true;
}

function boundedInteger(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^[1-9][0-9]{0,2}$/.test(value)) return null;
  return Number(value) <= max ? Number(value) : null;
}

function readPagination(params: URLSearchParams) {
  const page = boundedInteger(params.get("page"), 1, 500);
  const limit = boundedInteger(params.get("limit"), 12, 50);
  if (!page || !limit) return null;
  return { page, limit, skip: (page - 1) * limit };
}

export type Pagination = NonNullable<ReturnType<typeof readPagination>>;

export function productQuery(params: URLSearchParams) {
  if (!knownParams(params, ["page", "limit", "brand", "category", "featured", "search", "sort"])) return null;
  const pagination = readPagination(params);
  const brand = params.get("brand");
  const category = params.get("category");
  const featured = params.get("featured");
  const search = params.get("search")?.trim() ?? null;
  const sort = productSorts.find(value => value === (params.get("sort") ?? "newest"));
  if (!pagination || !sort || (brand !== null && !validSlug(brand)) ||
      (category !== null && !validSlug(category)) ||
      (featured !== null && featured !== "true" && featured !== "false") ||
      (search !== null && (!search || search.length > 100 || /[\u0000-\u001f\u007f]/.test(search)))) return null;
  return { ...pagination, brand, category, featured: featured === null ? undefined : featured === "true", search, sort };
}

export function reviewQuery(params: URLSearchParams) {
  if (!knownParams(params, ["page", "limit", "sort"])) return null;
  const pagination = readPagination(params);
  const sort = reviewSorts.find(value => value === (params.get("sort") ?? "newest"));
  return pagination && sort ? { ...pagination, sort } : null;
}

export function taxonomyQuery(params: URLSearchParams) {
  return knownParams(params, ["page", "limit"]) ? readPagination(params) : null;
}
