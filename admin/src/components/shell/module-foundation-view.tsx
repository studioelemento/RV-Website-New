import { Lock, Layers } from "lucide-react";
import Link from "next/link";
import { resolveAdminBreadcrumbs } from "@/lib/navigation";
import { AdminPageHeader, AdminSectionPanel, AdminStatusBadge } from "@/components/ui";

export function AdminAccessDeniedPanel({ returnHref = "/account" }: { returnHref?: string }) {
  return (
    <div>
      <AdminPageHeader
        title="Access Restricted"
        description="Your assigned administrator role does not include access to this section."
      />
      <AdminSectionPanel>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
          <div
            style={{
              width: "2.75rem",
              height: "2.75rem",
              borderRadius: "10px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "var(--admin-danger)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <Lock size={19} />
          </div>
          <div style={{ flex: "1 1 18rem" }}>
            <h2 style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--admin-navy)" }}>
              Permission Required (HTTP 403)
            </h2>
            <p style={{ margin: "0.35rem 0 0", fontSize: "0.875rem", color: "var(--admin-muted)", lineHeight: 1.55, maxWidth: "56ch" }}>
              Route access is validated on the server against your current role assignments. Contact a Super Administrator if your responsibilities require expanded access.
            </p>
            <div style={{ marginTop: "1rem", display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
              <Link href={returnHref} className="admin-btn admin-btn-primary admin-btn-sm">
                Return to Permitted Workspace
              </Link>
              <Link href="/account" className="admin-btn admin-btn-secondary admin-btn-sm">
                My Account
              </Link>
            </div>
          </div>
        </div>
      </AdminSectionPanel>
    </div>
  );
}

type AdminModuleFoundationProps = {
  pathname: string;
  title: string;
  description: string;
  plannedPhase: string;
  capabilities: readonly string[];
};

export function AdminModuleFoundation({
  pathname,
  title,
  description,
  plannedPhase,
  capabilities,
}: AdminModuleFoundationProps) {
  const breadcrumbs = resolveAdminBreadcrumbs(pathname);

  return (
    <div>
      <AdminPageHeader
        title={title}
        description={description}
        breadcrumbs={breadcrumbs}
        summary={
          <AdminStatusBadge tone="info">
            Scheduled for {plannedPhase}
          </AdminStatusBadge>
        }
      />

      <AdminSectionPanel
        title="Module Foundation Ready"
        description="Route authorization, navigation state, and shared interface structure are active. Operational workflows will be enabled in the dedicated implementation phase."
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
          <div
            style={{
              width: "2.75rem",
              height: "2.75rem",
              borderRadius: "10px",
              background: "var(--admin-bg)",
              border: "1px solid var(--admin-border)",
              color: "var(--admin-navy)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <Layers size={19} />
          </div>

          <div style={{ flex: "1 1 20rem" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--admin-navy)" }}>
              Planned {plannedPhase} Capabilities
            </h3>
            <ul
              style={{
                margin: "0.55rem 0 0",
                paddingLeft: "1.15rem",
                display: "grid",
                gap: "0.35rem",
                fontSize: "0.875rem",
                color: "var(--admin-text)",
                lineHeight: 1.5,
              }}
            >
              {capabilities.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </AdminSectionPanel>
    </div>
  );
}
