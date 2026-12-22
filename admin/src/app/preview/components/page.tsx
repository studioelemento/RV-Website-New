import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ComponentLibraryShowcase } from "@/components/preview/component-library-showcase";
import { AdminShell } from "@/components/shell/admin-shell";
import { requireAdminShellSession } from "@/lib/admin-auth-guard";
import { adminSidebarCookieName } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Component Library Preview | RV Brothers Admin",
};

export default async function AdminComponentLibraryPreviewPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const sessionState = await requireAdminShellSession();
  const cookieStore = await cookies();
  const initialCollapsed = cookieStore.get(adminSidebarCookieName)?.value === "collapsed";

  return (
    <AdminShell sessionState={sessionState} initialCollapsed={initialCollapsed}>
      <ComponentLibraryShowcase />
    </AdminShell>
  );
}
