import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { InvoiceSettingsView } from "@/components/settings/invoice-settings-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function InvoicingSettingsPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["invoices.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  return <InvoiceSettingsView canConfigure={guard.session.admin.permissions.includes("invoices.issue")} />;
}
