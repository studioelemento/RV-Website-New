import { catalogueGet, CatalogueQueryError } from "@/http/catalogue";
import { listCatalogueBrands } from "@/services/catalogue/catalogue";
import { taxonomyQuery } from "@/validation/catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return catalogueGet(async () => {
    const query = taxonomyQuery(new URL(request.url).searchParams);
    if (!query) throw new CatalogueQueryError();
    return listCatalogueBrands(query);
  });
}
