import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAuthShell } from "@/components/auth-shell";
import { TokenPasswordForm } from "@/components/token-password-form";
import { adminFeaturesEnabled } from "@/lib/backend-relay";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Activate Administrator Account | RV Brothers Admin",
};

type SearchParams = Promise<{ token?: string }>;

export default async function AdminActivatePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  if (!adminFeaturesEnabled()) {
    redirect("/login");
  }

  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";

  return (
    <AdminAuthShell
      title="Activate Administrator Account"
      subtitle="Set your password to activate your administrator account. You will enrol two-factor authentication on first sign-in."
    >
      <TokenPasswordForm mode="activate" initialToken={token} />
    </AdminAuthShell>
  );
}
