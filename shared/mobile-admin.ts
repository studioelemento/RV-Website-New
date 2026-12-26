import type { AdminPermissionKey } from "./admin";

export const mobileSections = ["orders", "products", "reviews", "enquiries"] as const;
export type MobileSection = typeof mobileSections[number];
export const mobileReadPermissions: Record<MobileSection, AdminPermissionKey> = {
  orders: "orders.read", products: "products.read", reviews: "reviews.read", enquiries: "enquiries.read",
};
export type MobileActivity = { id: string; kind: MobileSection; recordId: string; createdAt: string };

/** Provider-tagged keys fit the existing unique device column; never truncate tokens. */
export function normalizeMobilePushToken(provider: unknown, value: unknown): string | null {
  if (typeof value !== "string" || value !== value.trim()) return null;
  if (provider === "FCM") return /^[A-Za-z0-9_:-]{20,251}$/.test(value) ? `FCM:${value}` : null;
  if (provider !== undefined && provider !== "EXPO") return null;
  return value.length <= 255 && /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/.test(value) ? value : null;
}

/** Deliberate allowlist: mobile credentials cannot edit products or other admin modules. */
export function mobilePermissionFor(method: string, parts: string[]): AdminPermissionKey | "authenticated" | null {
  const [section, id, action] = parts;
  if (method === "GET" && parts.length === 1 && ["session", "activity"].includes(section)) return "authenticated";
  if (["POST", "DELETE"].includes(method) && parts.length === 1 && ["devices", "logout"].includes(section)) return "authenticated";
  if (method === "GET" && parts.length <= 2 && mobileSections.includes(section as MobileSection)) return mobileReadPermissions[section as MobileSection];
  if (method !== "POST" || parts.length !== 3 || !id) return null;
  if (section === "products" && action === "stock") return "inventory.adjust";
  if (section === "orders" && ["status", "shipment", "note"].includes(action)) return "orders.update";
  if (section === "orders" && action === "cancellation") return "orders.cancel";
  if (section === "reviews" && ["moderate", "reply"].includes(action)) return "reviews.moderate";
  if (section === "enquiries" && ["status", "note", "reply"].includes(action)) return "enquiries.manage";
  return null;
}

export function parseMobileTarget(data: Record<string, unknown>): { section: MobileSection; id: string } | null {
  if (!mobileSections.includes(data.kind as MobileSection) || typeof data.recordId !== "string" || !/^[a-zA-Z0-9_-]{1,30}$/.test(data.recordId)) return null;
  return { section: data.kind as MobileSection, id: data.recordId };
}
