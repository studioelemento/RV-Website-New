import Link from "next/link";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Security Settings | RV Brothers Admin" };

type SecurityPolicy = { idleMinutes: number; absoluteHours: number; loginAttempts: number; loginLockMinutes: number; mfaAttempts: number; mfaLockMinutes: number };

export default async function AdministrationSecurityPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["admin_accounts.read", "audit_logs.read"], match: "any" });
  if (!gate.allowed) return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  const result = await relayAdminBackend("/api/v1/admin/security/policy", { method: "GET", includeSession: true });
  const policy = result.ok && result.payload.ok === true ? result.payload.data as SecurityPolicy : null;
  return <div>
    <AdminPageHeader title="Security" description="Review the current administrator authentication policy." />
    <AdminSectionPanel title="Authentication policy" description="These settings are read-only and managed by the server configuration.">
      {policy ? <dl style={{ display: "grid", gap: "1rem", margin: 0 }}>
        <div><dt><strong>Idle session timeout</strong></dt><dd>{policy.idleMinutes} minutes</dd></div>
        <div><dt><strong>Maximum session lifetime</strong></dt><dd>{policy.absoluteHours} hours</dd></div>
        <div><dt><strong>Sign-in lockout</strong></dt><dd>{policy.loginAttempts} failed attempts; locked for {policy.loginLockMinutes} minutes</dd></div>
        <div><dt><strong>Two-factor lockout</strong></dt><dd>{policy.mfaAttempts} failed attempts; locked for {policy.mfaLockMinutes} minutes</dd></div>
      </dl> : <p role="alert">Security policy is currently unavailable. Please try again later.</p>}
    </AdminSectionPanel>
    <div style={{ marginTop: "1rem" }}><AdminSectionPanel title="Your account">
      <p>Turn MFA on or off and manage your recovery codes in <Link href="/account">My Account</Link>.</p>
    </AdminSectionPanel></div>
  </div>;
}
