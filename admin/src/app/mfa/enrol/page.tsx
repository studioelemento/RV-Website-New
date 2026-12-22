import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminAuthShell } from "@/components/auth-shell";
import { MfaEnrolForm } from "@/components/mfa-enrol-form";
import {
  adminFeaturesEnabled,
  getAdminServerSession,
  hasAdminMfaChallengeCookie,
} from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Enrol Two-Factor Authentication | RV Brothers Admin",
};

export default async function AdminMfaEnrolPage() {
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
      wide
      title="Enrol Two-Factor Authentication"
      subtitle="Scan the QR code below using a TOTP authenticator app, then enter the 6-digit verification code."
    >
      <MfaEnrolForm />
    </AdminAuthShell>
  );
}
