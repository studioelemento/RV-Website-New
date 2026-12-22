import type { Metadata } from "next";
import { AccountView } from "@/components/account-view";
import { requireAdminShellSession } from "@/lib/admin-auth-guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Account | RV Brothers Admin",
};

export default async function AdminAccountPage() {
  const sessionState = await requireAdminShellSession();
  return <AccountView sessionState={sessionState} />;
}
