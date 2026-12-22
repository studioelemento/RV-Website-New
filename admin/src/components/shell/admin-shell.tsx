"use client";

import type { AdminSessionStateDto } from "@shared/admin";
import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  adminSidebarCookieName,
  filterAdminNavigationForProfile,
  isParentNavActive,
  isRouteMatch,
  resolveAdminBreadcrumbs,
  resolveFirstAccessibleAdminRoute,
  type AdminNavGroup,
  type AdminNavItem,
} from "@/lib/navigation";
import {
  AdminBreadcrumbs,
  AdminContentContainer,
  AdminDropdownMenu,
  AdminToastProvider,
  AdminTooltip,
  type AdminMenuItem,
} from "@/components/ui";
import { AdminNavIcon } from "./nav-icon";

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function SidebarNavContent({
  groups,
  pathname,
  collapsed,
  expandedSubmenus,
  onToggleSubmenu,
  onNavigate,
}: {
  groups: readonly AdminNavGroup[];
  pathname: string;
  collapsed: boolean;
  expandedSubmenus: Record<string, boolean>;
  onToggleSubmenu: (id: string, currentlyOpen: boolean) => void;
  onNavigate?: () => void;
}) {
  return (
    <div className="admin-sidebar-scroll">
      {groups.map((group) => (
        <div key={group.id} className="admin-nav-group">
          {!collapsed ? <p className="admin-nav-group-label">{group.label}</p> : null}
          <ul className="admin-nav-list">
            {group.items.map((item: AdminNavItem) => {
              const hasChildren = Boolean(item.children && item.children.length > 0);
              const parentActive = isParentNavActive(pathname, item);
              const isOpen = expandedSubmenus[item.id] ?? parentActive;

              if (collapsed) {
                return (
                  <li key={item.id} className="admin-nav-item-wrap">
                    <AdminTooltip label={item.label} enabled>
                      <Link
                        href={item.href}
                        className="admin-nav-link"
                        data-active={parentActive ? "true" : undefined}
                        aria-label={item.label}
                        aria-current={parentActive && !hasChildren ? "page" : undefined}
                        onClick={onNavigate}
                      >
                        <AdminNavIcon name={item.icon} size={18} />
                      </Link>
                    </AdminTooltip>
                  </li>
                );
              }

              if (hasChildren && item.children) {
                return (
                  <li key={item.id} className="admin-nav-item-wrap">
                    <button
                      type="button"
                      className="admin-nav-link"
                      data-active={parentActive ? "true" : undefined}
                      aria-expanded={isOpen}
                      aria-controls={`nav-group-${item.id}`}
                      onClick={() => onToggleSubmenu(item.id, isOpen)}
                    >
                      <span className="admin-nav-link-inner">
                        <AdminNavIcon name={item.icon} size={18} />
                        <span className="admin-nav-link-text">{item.label}</span>
                      </span>
                      {isOpen ? (
                        <ChevronDown size={15} aria-hidden="true" style={{ flexShrink: 0, opacity: 0.78 }} />
                      ) : (
                        <ChevronRight size={15} aria-hidden="true" style={{ flexShrink: 0, opacity: 0.78 }} />
                      )}
                    </button>

                    {isOpen ? (
                      <ul id={`nav-group-${item.id}`} className="admin-nav-sublist">
                        {item.children.map((sub) => {
                          const subActive = isRouteMatch(pathname, sub.href) && (
                            sub.href !== item.href || pathname === sub.href
                          );
                          return (
                            <li key={sub.id}>
                              <Link
                                href={sub.href}
                                className="admin-nav-sublink"
                                data-active={subActive ? "true" : undefined}
                                aria-current={subActive ? "page" : undefined}
                                onClick={onNavigate}
                              >
                                {sub.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              }

              return (
                <li key={item.id} className="admin-nav-item-wrap">
                  <Link
                    href={item.href}
                    className="admin-nav-link"
                    data-active={parentActive ? "true" : undefined}
                    aria-current={parentActive ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    <span className="admin-nav-link-inner">
                      <AdminNavIcon name={item.icon} size={18} />
                      <span className="admin-nav-link-text">{item.label}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

type AdminShellProps = {
  sessionState: AdminSessionStateDto;
  initialCollapsed: boolean;
  children: ReactNode;
};

export function AdminShell({
  sessionState,
  initialCollapsed,
  children,
}: AdminShellProps) {
  const pathname = usePathname() || "/dashboard";
  const router = useRouter();
  const { admin } = sessionState;

  const navGroups = useMemo(() => filterAdminNavigationForProfile(admin), [admin]);
  const rootHref = useMemo(() => resolveFirstAccessibleAdminRoute(admin), [admin]);
  const breadcrumbs = useMemo(() => resolveAdminBreadcrumbs(pathname, navGroups), [pathname, navGroups]);

  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [expandedSubmenus, setExpandedSubmenus] = useState<Record<string, boolean>>({});

  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileDrawerRef = useRef<HTMLElement | null>(null);
  const prevMobileOpenRef = useRef(false);

  // Mobile drawer accessibility: scroll lock, focus trap, Escape & focus restore
  useEffect(() => {
    if (!mobileOpen) {
      if (prevMobileOpenRef.current) {
        mobileTriggerRef.current?.focus();
      }
      prevMobileOpenRef.current = false;
      return;
    }

    prevMobileOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      const firstFocusable = mobileDrawerRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      firstFocusable?.focus();
    }, 10);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab" || !mobileDrawerRef.current) return;
      const focusables = Array.from(
        mobileDrawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  const toggleDesktopSidebar = useCallback(() => {
    const next = !collapsed;
    const value = next ? "collapsed" : "expanded";
    document.cookie = `${adminSidebarCookieName}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
    try {
      window.localStorage.setItem(adminSidebarCookieName, value);
    } catch {
      // Ignore restricted storage contexts
    }
    setCollapsed(next);
  }, [collapsed]);

  const toggleSubmenu = useCallback((id: string, currentlyOpen: boolean) => {
    setExpandedSubmenus((prev) => ({ ...prev, [id]: !currentlyOpen }));
  }, []);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  }, [signingOut, router]);

  const canViewSecurity =
    admin.permissions.includes("admin_accounts.read") ||
    admin.permissions.includes("audit_logs.read");

  const accountMenuItems: AdminMenuItem[] = [
    {
      id: "my-account",
      label: "My Account",
      icon: <UserCheck size={15} />,
      href: "/account",
    },
    ...(canViewSecurity
      ? [
          {
            id: "security-settings",
            label: "Security & Audit",
            icon: <ShieldCheck size={15} />,
            href: "/administration/security",
          } satisfies AdminMenuItem,
        ]
      : []),
    { type: "divider", id: "account-divider" },
    {
      id: "sign-out",
      label: signingOut ? "Signing out..." : "Sign Out",
      icon: <LogOut size={15} />,
      tone: "destructive",
      disabled: signingOut,
      onSelect: handleSignOut,
    },
  ];

  const primaryRoleLabel = admin.roles.map((r) => r.name).join(", ") || "Administrator";
  const initials = getInitials(admin.fullName);

  return (
    <AdminToastProvider>
      <div className="admin-shell">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#102B3F] focus:shadow">
          Skip to main content
        </a>

        {/* Desktop Sidebar */}
        <aside
          aria-label="Primary admin navigation"
          className="admin-sidebar"
          data-collapsed={collapsed ? "true" : "false"}
        >
          <div className="admin-sidebar-brand">
            <Link
              href={rootHref}
              aria-label="RV Brothers Admin Home"
              style={{ display: "inline-flex", alignItems: "center", minWidth: 0, textDecoration: "none" }}
            >
              {collapsed ? (
                <Image
                  src="/brand/rv-brothers-logo-white.png"
                  alt="RV Brothers"
                  width={969}
                  height={229}
                  priority
                  style={{
                    width: "36px",
                    height: "28px",
                    objectFit: "cover",
                    objectPosition: "left center",
                  }}
                />
              ) : (
                <Image
                  src="/brand/rv-brothers-logo-white.png"
                  alt="RV Brothers Business Consortium"
                  width={969}
                  height={229}
                  priority
                  style={{ width: "162px", height: "auto" }}
                />
              )}
            </Link>
          </div>

          <nav aria-label="Admin modules" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
            <SidebarNavContent
              groups={navGroups}
              pathname={pathname}
              collapsed={collapsed}
              expandedSubmenus={expandedSubmenus}
              onToggleSubmenu={toggleSubmenu}
            />
          </nav>

          <div className="admin-sidebar-footer">
            <AdminTooltip label={`${admin.fullName} · ${primaryRoleLabel}`} enabled={collapsed}>
              <Link
                href="/account"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  minWidth: 0,
                  textDecoration: "none",
                  color: "inherit",
                  width: "100%",
                  justifyContent: collapsed ? "center" : "flex-start",
                }}
              >
                <span className="admin-avatar-circle" aria-hidden="true">
                  {initials}
                </span>
                {!collapsed ? (
                  <span style={{ minWidth: 0 }}>
                    <span
                      style={{
                        display: "block",
                        fontSize: "0.84rem",
                        fontWeight: 600,
                        color: "#ffffff",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {admin.fullName}
                    </span>
                    <span
                      style={{
                        display: "block",
                        fontSize: "0.73rem",
                        color: "#9bb8cb",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {primaryRoleLabel}
                    </span>
                  </span>
                ) : null}
              </Link>
            </AdminTooltip>
          </div>
        </aside>

        {/* Mobile / Tablet Off-Canvas Drawer */}
        {mobileOpen ? (
          <>
            <div
              className="admin-mobile-backdrop"
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
            />
            <aside
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation menu"
              className="admin-mobile-drawer"
            >
              <div className="admin-sidebar-brand">
                <Link
                  href={rootHref}
                  onClick={() => setMobileOpen(false)}
                  style={{ display: "inline-flex", alignItems: "center" }}
                >
                  <Image
                    src="/brand/rv-brothers-logo-white.png"
                    alt="RV Brothers Business Consortium"
                    width={969}
                    height={229}
                    style={{ width: "152px", height: "auto" }}
                  />
                </Link>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileOpen(false)}
                  style={{
                    width: "2.1rem",
                    height: "2.1rem",
                    display: "grid",
                    placeItems: "center",
                    borderRadius: "8px",
                    border: "1px solid rgb(255 255 255 / 20%)",
                    background: "transparent",
                    color: "#ffffff",
                    cursor: "pointer",
                  }}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile admin modules" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <SidebarNavContent
                  groups={navGroups}
                  pathname={pathname}
                  collapsed={false}
                  expandedSubmenus={expandedSubmenus}
                  onToggleSubmenu={toggleSubmenu}
                  onNavigate={() => setMobileOpen(false)}
                />
              </nav>

              <div className="admin-sidebar-footer">
                <span className="admin-avatar-circle" aria-hidden="true">
                  {initials}
                </span>
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: "0.84rem", fontWeight: 600, color: "#ffffff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {admin.fullName}
                  </p>
                  <p style={{ margin: 0, fontSize: "0.73rem", color: "#9bb8cb", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {primaryRoleLabel}
                  </p>
                </div>
              </div>
            </aside>
          </>
        ) : null}

        {/* Right Main Column */}
        <div className="admin-shell-main">
          <header className="admin-header">
            <div className="admin-header-left">
              <button
                type="button"
                onClick={toggleDesktopSidebar}
                aria-label={collapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
                aria-expanded={!collapsed}
                className="admin-icon-btn admin-desktop-toggle"
              >
                {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
              </button>

              <button
                ref={mobileTriggerRef}
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="admin-icon-btn admin-mobile-toggle"
              >
                <Menu size={17} aria-hidden="true" />
              </button>

              <AdminBreadcrumbs items={breadcrumbs} rootHref={rootHref} />
            </div>

            <AdminDropdownMenu
              triggerLabel={admin.fullName}
              triggerAriaLabel="Administrator account menu"
              items={accountMenuItems}
              header={
                <div>
                  <p style={{ margin: 0, fontSize: "0.84rem", fontWeight: 700, color: "var(--admin-navy)" }}>
                    {admin.fullName}
                  </p>
                  <p style={{ margin: "0.1rem 0 0", fontSize: "0.76rem", color: "var(--admin-muted)", wordBreak: "break-all" }}>
                    {admin.email}
                  </p>
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.73rem", fontWeight: 600, color: "var(--admin-active)" }}>
                    {primaryRoleLabel}
                  </p>
                </div>
              }
            />
          </header>

          <main id="main-content" style={{ flex: 1 }}>
            <AdminContentContainer>{children}</AdminContentContainer>
          </main>
        </div>
      </div>
    </AdminToastProvider>
  );
}
