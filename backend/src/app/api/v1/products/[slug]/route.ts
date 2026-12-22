import { catalogueGet, CatalogueQueryError } from "@/http/catalogue";
import { getCatalogueProduct, resolveCatalogueProductRedirect } from "@/services/catalogue/catalogue";
import { validSlug } from "@/validation/catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return catalogueGet(async () => {
    const { slug } = await params;
    if (!validSlug(slug)) throw new CatalogueQueryError();
    if (new URL(request.url).search) throw new CatalogueQueryError();
    const product = await getCatalogueProduct(slug);
    if (product) return product;
    const redirectToSlug = await resolveCatalogueProductRedirect(slug);
    return redirectToSlug ? { redirectToSlug } : null;
  });
}
