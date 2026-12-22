import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { ReportsView } from "@/components/reports/reports-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["reports.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const sp = await searchParams;
  const fixtureMode = process.env.NODE_ENV !== "production" && sp.fixturePreview === "1";
  return (
    <ReportsView
      initialFixtureMode={fixtureMode}
      canExport={guard.session.admin.permissions.includes("reports.export")}
    />
  );
}
