import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { adminModuleDefinitions, type AdminModuleKey } from "@/lib/module-definitions";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";
import { AdminAccessDeniedPanel, AdminModuleFoundation } from "./module-foundation-view";

export async function AdminProtectedModulePage({ moduleKey }: { moduleKey: AdminModuleKey }) {
  const def = adminModuleDefinitions[moduleKey];
  const gate = await checkAdminRoutePermission(def.requirement);

  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  return (
    <AdminModuleFoundation
      pathname={def.pathname}
      title={def.title}
      description={def.description}
      plannedPhase={def.plannedPhase}
      capabilities={def.capabilities}
    />
  );
}
