import { articleGet, ArticleQueryError } from "@/http/articles";
import { listPublicArticleCategories } from "@/services/articles/articles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return articleGet(async () => {
    if (Array.from(new URL(request.url).searchParams.keys()).length > 0) {
      throw new ArticleQueryError();
    }
    return listPublicArticleCategories();
  });
}
