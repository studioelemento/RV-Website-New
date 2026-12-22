import type { AdminPermissionKey, AdminProfileDto } from "@shared/admin";

export const adminSidebarCookieName = "rvb_admin_sidebar";

export type AdminIconName =
  | "LayoutDashboard"
  | "ShoppingBag"
  | "Package"
  | "Users"
  | "MessageSquareQuote"
  | "TicketPercent"
  | "Inbox"
  | "Globe"
  | "BarChart3"
  | "Settings"
  | "ShieldCheck";

export type AdminPermissionRequirement = {
  permissions: readonly AdminPermissionKey[];
  match?: "any" | "all";
};

export type AdminSubNavItem = {
  id: string;
  label: string;
  href: string;
  requirement: AdminPermissionRequirement;
};

export type AdminNavItem = {
  id: string;
  label: string;
  icon: AdminIconName;
  href: string;
  requirement: AdminPermissionRequirement;
  children?: readonly AdminSubNavItem[];
};

export type AdminNavGroup = {
  id: string;
  label: "WORKSPACE" | "COMMERCE" | "BUSINESS & WEBSITE" | "SYSTEM";
  items: readonly AdminNavItem[];
};

export const adminNavigationGroups: readonly AdminNavGroup[] = [
  {
    id: "workspace",
    label: "WORKSPACE",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: "LayoutDashboard",
        href: "/dashboard",
        requirement: { permissions: ["dashboard.read"], match: "any" },
      },
    ],
  },
  {
    id: "commerce",
    label: "COMMERCE",
    items: [
      {
        id: "orders",
        label: "Orders",
        icon: "ShoppingBag",
        href: "/orders",
        requirement: {
          permissions: ["orders.read", "orders.cancel", "orders.returns", "orders.refund", "invoices.read"],
          match: "any",
        },
        children: [
          {
            id: "orders-all",
            label: "All Orders",
            href: "/orders",
            requirement: { permissions: ["orders.read"] },
          },
          {
            id: "orders-cancellations",
            label: "Cancellation Requests",
            href: "/orders/cancellations",
            requirement: { permissions: ["orders.cancel"] },
          },
          {
            id: "orders-returns",
            label: "Returns & Replacements",
            href: "/orders/returns",
            requirement: { permissions: ["orders.returns"] },
          },
          {
            id: "orders-refunds",
            label: "Refunds",
            href: "/orders/refunds",
            requirement: { permissions: ["orders.refund"] },
          },
          {
            id: "orders-invoices",
            label: "Invoices",
            href: "/orders/invoices",
            requirement: { permissions: ["invoices.read"] },
          },
        ],
      },
      {
        id: "products",
        label: "Products",
        icon: "Package",
        href: "/products",
        requirement: {
          permissions: [
            "products.read",
            "categories.read",
            "brands.read",
            "variants.read",
            "inventory.read",
          ],
          match: "any",
        },
        children: [
          {
            id: "products-all",
            label: "All Products",
            href: "/products",
            requirement: { permissions: ["products.read"] },
          },
          {
            id: "products-categories",
            label: "Categories",
            href: "/products/categories",
            requirement: { permissions: ["categories.read"] },
          },
          {
            id: "products-brands",
            label: "Brands",
            href: "/products/brands",
            requirement: { permissions: ["brands.read"] },
          },
          {
            id: "products-attributes",
            label: "Attributes",
            href: "/products/attributes",
            requirement: { permissions: ["variants.read"] },
          },
          {
            id: "products-inventory",
            label: "Inventory",
            href: "/products/inventory",
            requirement: { permissions: ["inventory.read"] },
          },
        ],
      },
      {
        id: "customers",
        label: "Customers",
        icon: "Users",
        href: "/customers",
        requirement: { permissions: ["customers.read"] },
      },
      {
        id: "reviews",
        label: "Reviews",
        icon: "MessageSquareQuote",
        href: "/reviews",
        requirement: { permissions: ["reviews.read"] },
      },
      {
        id: "coupons",
        label: "Coupons",
        icon: "TicketPercent",
        href: "/coupons",
        requirement: { permissions: ["coupons.read"] },
      },
    ],
  },
  {
    id: "business-website",
    label: "BUSINESS & WEBSITE",
    items: [
      {
        id: "enquiries",
        label: "Enquiries",
        icon: "Inbox",
        href: "/enquiries",
        requirement: { permissions: ["enquiries.read"] },
      },
      {
        id: "website",
        label: "Website",
        icon: "Globe",
        href: "/website/homepage",
        requirement: {
          permissions: [
            "corporate.read",
            "articles.read",
            "media.read",
            "policies.read",
            "seo.read",
          ],
          match: "any",
        },
        children: [
          {
            id: "website-homepage",
            label: "Homepage",
            href: "/website/homepage",
            requirement: { permissions: ["corporate.read"] },
          },
          {
            id: "website-corporate-pages",
            label: "Corporate Pages",
            href: "/website/corporate-pages",
            requirement: { permissions: ["corporate.read"] },
          },
          {
            id: "website-insights",
            label: "Insights",
            href: "/website/insights",
            requirement: { permissions: ["articles.read"] },
          },
          {
            id: "website-media",
            label: "Media Library",
            href: "/website/media",
            requirement: { permissions: ["media.read"] },
          },
          {
            id: "website-policies",
            label: "Website Policies",
            href: "/website/policies",
            requirement: { permissions: ["policies.read"] },
          },
          {
            id: "website-seo",
            label: "SEO Settings",
            href: "/website/seo",
            requirement: { permissions: ["seo.read"] },
          },
        ],
      },
      {
        id: "reports",
        label: "Reports",
        icon: "BarChart3",
        href: "/reports",
        requirement: { permissions: ["reports.read"] },
      },
    ],
  },
  {
    id: "system",
    label: "SYSTEM",
    items: [
      {
        id: "settings",
        label: "Settings",
        icon: "Settings",
        href: "/settings/general",
        requirement: {
          permissions: [
            "corporate.read",
            "shipping.read",
            "tax.read",
            "payments.read",
            "integrations.read",
            "orders.update",
            "enquiries.manage",
          ],
          match: "any",
        },
        children: [
          {
            id: "settings-general",
            label: "General Settings",
            href: "/settings/general",
            requirement: { permissions: ["corporate.read"] },
          },
          {
            id: "settings-shipping",
            label: "Shipping",
            href: "/settings/shipping",
            requirement: { permissions: ["shipping.read"] },
          },
          {
            id: "settings-taxes",
            label: "Taxes",
            href: "/settings/taxes",
            requirement: { permissions: ["tax.read"] },
          },
          {
            id: "settings-invoicing",
            label: "Invoicing",
            href: "/settings/invoicing",
            requirement: { permissions: ["invoices.read"] },
          },
          {
            id: "settings-business-calendar",
            label: "Business Calendar",
            href: "/settings/business-calendar",
            requirement: { permissions: ["orders.read", "shipping.read"], match: "any" },
          },
          {
            id: "settings-payments",
            label: "Payments",
            href: "/settings/payments",
            requirement: { permissions: ["payments.read"] },
          },
          {
            id: "settings-integrations",
            label: "Integrations",
            href: "/settings/integrations",
            requirement: { permissions: ["integrations.read"] },
          },
          {
            id: "settings-notifications",
            label: "Notifications",
            href: "/settings/notifications",
            requirement: { permissions: ["orders.update", "enquiries.manage"], match: "any" },
          },
        ],
      },
      {
        id: "administration",
        label: "Administration",
        icon: "ShieldCheck",
        href: "/administration/administrators",
        requirement: {
          permissions: ["admin_accounts.read", "roles.read", "audit_logs.read"],
          match: "any",
        },
        children: [
          {
            id: "administration-administrators",
            label: "Administrators",
            href: "/administration/administrators",
            requirement: { permissions: ["admin_accounts.read"] },
          },
          {
            id: "administration-roles",
            label: "Roles & Permissions",
            href: "/administration/roles",
            requirement: { permissions: ["roles.read"] },
          },
          {
            id: "administration-audit-logs",
            label: "Audit Logs",
            href: "/administration/audit-logs",
            requirement: { permissions: ["audit_logs.read"] },
          },
          {
            id: "administration-security",
            label: "Security",
            href: "/administration/security",
            requirement: { permissions: ["admin_accounts.read", "audit_logs.read"], match: "any" },
          },
        ],
      },
    ],
  },
];

export function satisfiesRequirement(
  grantedPermissions: readonly AdminPermissionKey[],
  requirement: AdminPermissionRequirement,
): boolean {
  if (requirement.permissions.length === 0) return true;
  if (requirement.match === "all") {
    return requirement.permissions.every((key) => grantedPermissions.includes(key));
  }
  return requirement.permissions.some((key) => grantedPermissions.includes(key));
}

export function filterAdminNavigationForProfile(admin: AdminProfileDto): AdminNavGroup[] {
  const groups: AdminNavGroup[] = [];

  for (const group of adminNavigationGroups) {
    const items: AdminNavItem[] = [];

    for (const item of group.items) {
      if (item.children && item.children.length > 0) {
        const visibleChildren = item.children.filter((child) =>
          satisfiesRequirement(admin.permissions, child.requirement),
        );
        if (visibleChildren.length === 0) continue;
        items.push({
          ...item,
          href: visibleChildren[0].href,
          children: visibleChildren,
        });
      } else if (satisfiesRequirement(admin.permissions, item.requirement)) {
        items.push(item);
      }
    }

    if (items.length > 0) {
      groups.push({ ...group, items });
    }
  }

  return groups;
}

export function resolveFirstAccessibleAdminRoute(admin: AdminProfileDto): string {
  const groups = filterAdminNavigationForProfile(admin);
  const firstItem = groups[0]?.items[0];
  return firstItem?.href || "/account";
}

export function isRouteMatch(pathname: string, targetHref: string): boolean {
  if (pathname === targetHref) return true;
  return pathname.startsWith(`${targetHref}/`);
}

export function isParentNavActive(pathname: string, item: AdminNavItem): boolean {
  if (item.children && item.children.length > 0) {
    return item.children.some((child) => isRouteMatch(pathname, child.href));
  }
  return isRouteMatch(pathname, item.href);
}

export type AdminBreadcrumbEntry = {
  label: string;
  href?: string;
};

export function resolveAdminBreadcrumbs(
  pathname: string,
  allowedGroups: readonly AdminNavGroup[] = adminNavigationGroups,
): AdminBreadcrumbEntry[] {
  if (pathname === "/account") {
    return [{ label: "Account & Security" }];
  }
  if (pathname === "/preview/components") {
    return [{ label: "Component Library Preview" }];
  }

  for (const group of allowedGroups) {
    for (const item of group.items) {
      if (item.children && item.children.length > 0) {
        const ordersChild = item.children.find((child) => child.href === "/orders");
        if (
          ordersChild &&
          /^\/orders\/(?!cancellations$|returns$|refunds$)[^/]+$/.test(pathname)
        ) {
          return [
            { label: item.label, href: item.href },
            { label: ordersChild.label, href: ordersChild.href },
            { label: "Order Details" },
          ];
        }
        const productsChild = item.children.find((child) => child.href === "/products");
        if (productsChild) {
          if (pathname === "/products/new") {
            return [
              { label: item.label, href: item.href },
              { label: productsChild.label, href: productsChild.href },
              { label: "Add Product" },
            ];
          }
          if (/^\/products\/[^/]+\/edit$/.test(pathname)) {
            return [
              { label: item.label, href: item.href },
              { label: productsChild.label, href: productsChild.href },
              { label: "Edit Product" },
            ];
          }
        }
        const exactChild = item.children.find((child) => child.href === pathname);
        if (exactChild) {
          return [{ label: item.label, href: item.href }, { label: exactChild.label }];
        }
        const prefixChild = item.children.find((child) => isRouteMatch(pathname, child.href));
        if (prefixChild) {
          return [
            { label: item.label, href: item.href },
            { label: prefixChild.label, href: prefixChild.href },
          ];
        }
      } else if (isRouteMatch(pathname, item.href)) {
        return [{ label: item.label }];
      }
    }
  }

  return [{ label: "Access Restricted" }];
}
