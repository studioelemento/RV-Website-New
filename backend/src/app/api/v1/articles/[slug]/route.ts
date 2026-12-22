import { articleGet } from "@/http/articles";
import { getPublicArticleBySlug } from "@/services/articles/articles";
import { parseArticleSlugParam } from "@/validation/articles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export function GET(_request: Request, { params }: Params) {
  return articleGet(async () => {
    const { slug } = await params;
    const validSlug = parseArticleSlugParam(slug);
    if (!validSlug) return null;
    return getPublicArticleBySlug(validSlug);
  });
}
