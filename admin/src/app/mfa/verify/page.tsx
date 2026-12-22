import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAuthShell } from "@/components/auth-shell";
import { MfaVerifyForm } from "@/components/mfa-verify-form";
import {
  adminFeaturesEnabled,
  getAdminServerSession,
  hasAdminMfaChallengeCookie,
} from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Two-Factor Verification | RV Brothers Admin",
};

export default async function AdminMfaVerifyPage() {
  if (!adminFeaturesEnabled()) {
    redirect("/login");
  }

  const session = await getAdminServerSession();
  if (session?.authenticated) {
    redirect(resolveFirstAccessibleAdminRoute(session.admin));
  }

  const hasChallenge = await hasAdminMfaChallengeCookie();
  if (!hasChallenge) {
    redirect("/login");
  }

  return (
    <AdminAuthShell
      title="Two-Factor Verification"
      subtitle="Complete sign-in by entering a code from your authenticator app or a single-use recovery code."
    >
      <MfaVerifyForm />
    </AdminAuthShell>
  );
}
