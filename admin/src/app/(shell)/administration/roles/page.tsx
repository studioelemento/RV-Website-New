import type { Metadata } from "next";
import { AdminProtectedModulePage } from "@/components/shell/protected-module-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Roles & Permissions | RV Brothers Admin" };

export default function AdministrationRolesPage() {
  return <AdminProtectedModulePage moduleKey="adminRoles" />;
}
