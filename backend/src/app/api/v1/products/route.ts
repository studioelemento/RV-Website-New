import { catalogueGet, CatalogueQueryError } from "@/http/catalogue";
import { listCatalogue } from "@/services/catalogue/catalogue";
import { productQuery } from "@/validation/catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return catalogueGet(async () => {
    const query = productQuery(new URL(request.url).searchParams);
    if (!query) throw new CatalogueQueryError();
    return listCatalogue(query);
  });
}
