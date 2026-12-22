import type { Metadata } from "next";
import { MediaLibraryView } from "@/components/cms/media-library-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Media Library | RV Brothers Admin" };

export default async function WebsiteMediaPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["media.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const canManage = guard.session.admin.permissions.includes("media.manage");
  return <MediaLibraryView canManage={canManage} />;
}
