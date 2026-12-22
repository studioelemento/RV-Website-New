import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { InvoicesView } from "@/components/invoices/invoices-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["invoices.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const sp = await searchParams;
  const fixtureMode = process.env.NODE_ENV !== "production" && sp.fixturePreview === "1";
  return (
    <InvoicesView
      initialFixtureMode={fixtureMode}
      canIssue={guard.session.admin.permissions.includes("invoices.issue")}
    />
  );
}
