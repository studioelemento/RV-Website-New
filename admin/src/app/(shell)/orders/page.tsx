import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { OrdersListView } from "@/components/orders/orders-list-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ fixturePreview?: string; status?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["orders.read"] });
  if (!guard.allowed) {
    return (
      <AdminAccessDeniedPanel
        returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)}
      />
    );
  }
  const sp = await searchParams;
  const fixtureMode = process.env.NODE_ENV !== "production" && sp.fixturePreview === "1";
  return (
    <OrdersListView
      initialFixtureMode={fixtureMode}
      initialStatusFilter={sp.status}
    />
  );
}
