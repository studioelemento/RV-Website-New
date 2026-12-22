import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminAuthShell } from "@/components/auth-shell";

export const metadata: Metadata = {
  title: "Session Expired | RV Brothers Admin",
};

export default function AdminSessionExpiredPage() {
  return (
    <AdminAuthShell
      title="Session Expired"
      subtitle="Your administrator session ended due to inactivity, maximum lifetime policy, or explicit security revocation."
    >
      <div style={{ marginTop: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div role="status" className="admin-alert admin-alert-warning">
          <Clock size={18} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <span>
            Please authenticate again with your password and two-factor authenticator code to resume work.
          </span>
        </div>

        <Link href="/login" className="admin-btn admin-btn-primary">
          Sign In Again
        </Link>
      </div>
    </AdminAuthShell>
  );
}
