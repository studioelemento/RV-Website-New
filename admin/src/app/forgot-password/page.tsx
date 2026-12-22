import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { adminFeaturesEnabled, getAdminServerSession } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Password Recovery | RV Brothers Admin",
};

export default async function AdminForgotPasswordPage() {
  if (!adminFeaturesEnabled()) {
    redirect("/login");
  }

  const session = await getAdminServerSession();
  if (session?.authenticated) {
    redirect(resolveFirstAccessibleAdminRoute(session.admin));
  }

  return (
    <AdminAuthShell
      title="Password Recovery"
      subtitle="Enter your administrator email address. Password recovery preserves mandatory two-factor authentication."
    >
      <ForgotPasswordForm />
    </AdminAuthShell>
  );
}
