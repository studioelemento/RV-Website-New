import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminBreadcrumbEntry } from "@/lib/navigation";

type AdminBreadcrumbsProps = {
  items: readonly AdminBreadcrumbEntry[];
  rootHref?: string;
};

export function AdminBreadcrumbs({ items, rootHref = "/dashboard" }: AdminBreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="admin-breadcrumbs">
      <Link href={rootHref} className="admin-breadcrumb-link">
        Admin
      </Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span
            key={`${item.label}-${idx}`}
            style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", minWidth: 0 }}
          >
            <ChevronRight size={14} style={{ color: "var(--admin-muted)", flexShrink: 0 }} aria-hidden="true" />
            {isLast || !item.href ? (
              <span className="admin-breadcrumb-current" aria-current={isLast ? "page" : undefined}>
                {item.label}
              </span>
            ) : (
              <Link href={item.href} className="admin-breadcrumb-link">
                {item.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

type AdminPageHeaderProps = {
  title: string;
  description?: string;
  breadcrumbs?: readonly AdminBreadcrumbEntry[];
  actions?: ReactNode;
  summary?: ReactNode;
};

export function AdminPageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  summary,
}: AdminPageHeaderProps) {
  return (
    <header style={{ marginBottom: "1.35rem" }}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <div style={{ marginBottom: "0.55rem" }}>
          <AdminBreadcrumbs items={breadcrumbs} />
        </div>
      ) : null}
      <div className="admin-page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="admin-page-title">{title}</h1>
          {description ? <p className="admin-page-desc">{description}</p> : null}
          {summary ? (
            <div style={{ marginTop: "0.65rem", display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
              {summary}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", alignItems: "center" }}>
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}

export function AdminContentContainer({ children }: { children: ReactNode }) {
  return <div className="admin-content-container">{children}</div>;
}

type AdminSectionPanelProps = {
  title?: string;
  description?: string;
  actions?: ReactNode;
  flush?: boolean;
  children: ReactNode;
};

export function AdminSectionPanel({
  title,
  description,
  actions,
  flush = false,
  children,
}: AdminSectionPanelProps) {
  return (
    <section className="admin-panel">
      {title || actions ? (
        <div className="admin-panel-header">
          <div>
            {title ? (
              <h2 style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--admin-navy)" }}>
                {title}
              </h2>
            ) : null}
            {description ? (
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.84rem", color: "var(--admin-muted)" }}>
                {description}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
              {actions}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className={flush ? undefined : "admin-panel-body"}>{children}</div>
    </section>
  );
}

type AdminToolbarProps = {
  left?: ReactNode;
  right?: ReactNode;
};

export function AdminToolbar({ left, right }: AdminToolbarProps) {
  return (
    <div className="admin-toolbar">
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", alignItems: "center", flex: "1 1 18rem" }}>
        {left}
      </div>
      {right ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem", alignItems: "center" }}>
          {right}
        </div>
      ) : null}
    </div>
  );
}
