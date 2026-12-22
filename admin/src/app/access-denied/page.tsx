import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminAuthShell } from "@/components/auth-shell";

export const metadata: Metadata = {
  title: "Access Denied | RV Brothers Admin",
};

export default function AdminAccessDeniedPage() {
  return (
    <AdminAuthShell
      title="Access Denied"
      subtitle="Your administrator account does not hold the required permission to access this resource."
    >
      <div style={{ marginTop: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div role="alert" className="admin-alert admin-alert-error">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>
            Role-based access control rejected this request (HTTP 403). Contact a Super Administrator if you require expanded permissions.
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
          <Link href="/" className="admin-btn admin-btn-primary">
            Return to Workspace
          </Link>
          <Link href="/login" className="admin-btn admin-btn-secondary">
            Sign In
          </Link>
        </div>
      </div>
    </AdminAuthShell>
  );
}
