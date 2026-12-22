import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { CustomerProfileView } from "@/components/customers/customer-profile-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ fixturePreview?: string }>;
}) {
  const guard = await checkAdminRoutePermission({ permissions: ["customers.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const { key } = await params;
  const sp = await searchParams;
  const fixtureMode = process.env.NODE_ENV !== "production" && sp.fixturePreview === "1";
  return (
    <CustomerProfileView
      customerKeyEncoded={key}
      initialFixtureMode={fixtureMode}
      canManageConsent={guard.session.admin.permissions.includes("customers.consent")}
    />
  );
}
