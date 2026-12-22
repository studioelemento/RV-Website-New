import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { RefundsView } from "@/components/orders/refunds-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function OrderRefundsPage({
  searchParams,
}: {
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["orders.refund"] });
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
    <RefundsView
      initialFixtureMode={fixtureMode}
      canApproveRefunds={guard.session.admin.permissions.includes("orders.refund.approve")}
    />
  );
}
