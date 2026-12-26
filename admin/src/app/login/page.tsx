import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/login-form";
import { adminFeaturesEnabled, getAdminServerSession } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In | RV Brothers Admin",
};

export default async function AdminLoginPage() {
  if (!adminFeaturesEnabled()) {
    return (
      <AdminAuthShell
        title="Administration Unavailable"
        subtitle="Administrative access is currently restricted in this environment."
      >
        <div role="status" className="admin-alert admin-alert-warning" style={{ marginTop: "1.5rem" }}>
          <span>The administration portal is disabled for this deployment mode.</span>
        </div>
      </AdminAuthShell>
    );
  }

  const session = await getAdminServerSession();
  if (session?.authenticated) {
    redirect(resolveFirstAccessibleAdminRoute(session.admin));
  }

  return (
    <AdminAuthShell
      title="Administrator Sign In"
      subtitle="Sign in with your administrator email and password. If MFA is on, verify your authenticator code next."
    >
      <LoginForm />
    </AdminAuthShell>
  );
}
