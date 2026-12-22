import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { CustomersListView } from "@/components/customers/customers-list-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["customers.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const sp = await searchParams;
  const fixtureMode = process.env.NODE_ENV !== "production" && sp.fixturePreview === "1";
  return <CustomersListView initialFixtureMode={fixtureMode} />;
}
