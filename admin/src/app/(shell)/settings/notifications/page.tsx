import type { Metadata } from "next";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { NotificationsOpsView } from "@/components/settings/notifications-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications & Scheduled Tasks | RV Brothers Admin" };

export default async function SettingsNotificationsPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["notifications.read", "scheduled_tasks.read"], match: "any" });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  return <NotificationsOpsView />;
}
