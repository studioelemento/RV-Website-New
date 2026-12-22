import Image from "next/image";
import type { ReactNode } from "react";

type AdminAuthShellProps = {
  title: string;
  subtitle: string;
  wide?: boolean;
  children: ReactNode;
};

export function AdminAuthShell({ title, subtitle, wide = false, children }: AdminAuthShellProps) {
  return (
    <div className="admin-auth-page">
      <aside className="admin-auth-brand-panel">
        <div>
          <Image
            src="/brand/rv-brothers-logo-white.png"
            alt="RV Brothers Business Consortium"
            width={969}
            height={229}
            priority
            className="admin-auth-brand-logo"
          />
        </div>

        <div className="admin-auth-brand-copy">
          <p className="admin-auth-brand-eyebrow">ADMINISTRATION PORTAL</p>
          <h2 className="admin-auth-brand-title">
            Security, Access Control &amp; Operations
          </h2>
          <p className="admin-auth-brand-desc">
            Restricted management workspace for authorised RV Brothers Business Consortium administrators. Two-factor authentication is mandatory for all sessions.
          </p>
        </div>

        <p className="admin-auth-brand-footer">
          © RV Brothers Business Consortium · Private Admin Access
        </p>
      </aside>

      <main id="main-content" className="admin-auth-main">
        <div className={`admin-auth-card ${wide ? "admin-auth-card-wide" : ""}`}>
          <h1 className="admin-auth-heading">{title}</h1>
          <p className="admin-auth-subtitle">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
