import type { Metadata } from "next";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { PaymentsTransactionsView } from "@/components/settings/payments-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments & Transactions | RV Brothers Admin" };

export default async function SettingsPaymentsPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["payments.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  return <PaymentsTransactionsView />;
}
