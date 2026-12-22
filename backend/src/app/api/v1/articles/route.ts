import { articleGet, ArticleQueryError } from "@/http/articles";
import { listPublicArticles } from "@/services/articles/articles";
import { parseArticleListQuery } from "@/validation/articles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return articleGet(async () => {
    const query = parseArticleListQuery(new URL(request.url).searchParams);
    if (!query) throw new ArticleQueryError();
    return listPublicArticles(query);
  });
}
