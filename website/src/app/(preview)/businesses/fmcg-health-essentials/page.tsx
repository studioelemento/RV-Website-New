import { BusinessDetailCmsView } from "@/components/cms/cms-page-renderers";
import { businessMetadata } from "@/components/businesses/detail-shell";
import { getPublishedCmsPage } from "@/lib/cms";
import { requireSitePreview } from "@/lib/preview";

export const dynamic = "force-dynamic";

const slug = "fmcg-health-essentials";

export const metadata = businessMetadata(slug);

export default async function Page() {
  await requireSitePreview();
  const cms = await getPublishedCmsPage("business-fmcg");
  return <BusinessDetailCmsView slug={slug} cms={cms} />;
}
