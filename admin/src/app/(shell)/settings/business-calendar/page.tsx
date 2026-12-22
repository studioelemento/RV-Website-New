import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { BusinessCalendarView } from "@/components/settings/business-calendar-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function BusinessCalendarPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["orders.read", "shipping.read"], match: "any" });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  return <BusinessCalendarView canConfigure={guard.session.admin.permissions.includes("shipping.configure")} />;
}
