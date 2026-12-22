import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { ReturnsView } from "@/components/orders/returns-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function OrderReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["orders.returns"] });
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
    <ReturnsView
      initialFixtureMode={fixtureMode}
      canAdjustInventory={guard.session.admin.permissions.includes("inventory.adjust")}
      canUpdateOrders={guard.session.admin.permissions.includes("orders.update")}
    />
  );
}
