import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/shell/admin-shell";
import { requireAdminShellSession } from "@/lib/admin-auth-guard";
import { adminSidebarCookieName } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAdminShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireAdminShellSession();
  const cookieStore = await cookies();
  const initialCollapsed = cookieStore.get(adminSidebarCookieName)?.value === "collapsed";

  return (
    <AdminShell sessionState={session} initialCollapsed={initialCollapsed}>
      {children}
    </AdminShell>
  );
}
