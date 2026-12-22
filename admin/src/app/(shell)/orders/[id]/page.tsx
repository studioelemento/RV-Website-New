import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["orders.read"] });
  if (!guard.allowed) {
    return (
      <AdminAccessDeniedPanel
        returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)}
      />
    );
  }
  const { id } = await params;
  const sp = await searchParams;
  const perms = guard.session.admin.permissions;
  const fixtureMode = process.env.NODE_ENV !== "production" && sp.fixturePreview === "1";

  return (
    <OrderDetailView
      orderId={id}
      canUpdateOrders={perms.includes("orders.update")}
      canCreateRefund={perms.includes("orders.refund")}
      canManageReturns={perms.includes("orders.returns")}
      initialFixtureMode={fixtureMode}
    />
  );
}
