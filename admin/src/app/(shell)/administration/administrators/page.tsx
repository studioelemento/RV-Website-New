import type { Metadata } from "next";
import { AdminProtectedModulePage } from "@/components/shell/protected-module-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administrators | RV Brothers Admin" };

export default function AdministrationAdministratorsPage() {
  return <AdminProtectedModulePage moduleKey="adminAdministrators" />;
}
