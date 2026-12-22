import { articleLimits } from "@shared/articles";
import { articleGet, ArticleQueryError } from "@/http/articles";
import { getHomepageArticles } from "@/services/articles/articles";
import { parseArticleLimitQuery } from "@/validation/articles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return articleGet(async () => {
    const limit = parseArticleLimitQuery(
      new URL(request.url).searchParams,
      articleLimits.homepageLimitDefault,
      12,
    );
    if (!limit) throw new ArticleQueryError();
    return getHomepageArticles(limit);
  });
}
