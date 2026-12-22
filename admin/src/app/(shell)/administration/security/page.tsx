import type { Metadata } from "next";
import { AdminProtectedModulePage } from "@/components/shell/protected-module-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Security Settings | RV Brothers Admin" };

export default function AdministrationSecurityPage() {
  return <AdminProtectedModulePage moduleKey="adminSecurity" />;
}
