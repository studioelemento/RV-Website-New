import { BusinessDetailCmsView } from "@/components/cms/cms-page-renderers";
import { businessMetadata } from "@/components/businesses/detail-shell";
import { getPublishedCmsPage } from "@/lib/cms";
import { requireSitePreview } from "@/lib/preview";

export const dynamic = "force-dynamic";

const slug = "industrial-fasteners-bearings";

export const metadata = businessMetadata(slug);

export default async function Page() {
  await requireSitePreview();
  const cms = await getPublishedCmsPage("business-industrial");
  return <BusinessDetailCmsView slug={slug} cms={cms} />;
}
