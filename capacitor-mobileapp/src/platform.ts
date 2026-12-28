import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";
import { Browser } from "@capacitor/browser";
import { apiBaseUrl } from "./config";
export const demoMode = import.meta.env.MODE === "demo";
export const emulatorMode = import.meta.env.MODE === "emulator";
const storageKey = "rvbrothers.capacitor.session";
let token: string | null = null;
const expired = new Set<() => void>();
export const onExpired = (callback: () => void) => {
  expired.add(callback);
  return () => {
    expired.delete(callback);
  };
};
export function safeHttps(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export async function storeToken(value: string | null) {
  if (value === null) token = null;
  if (!demoMode) {
    if (!Capacitor.isNativePlatform())
      throw new Error(
        "Use the installed Android app for administrator sign-in, or start the separate demo preview.",
      );
    if (value) await SecureStorage.set(storageKey, value);
    else await SecureStorage.remove(storageKey);
  }
  token = value;
}
export async function restoreToken() {
  if (demoMode) return token;
  if (!Capacitor.isNativePlatform()) return null;
  const saved = await SecureStorage.get(storageKey, false);
  token = typeof saved === "string" ? saved : null;
  return token;
}
export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  if (demoMode)
    return (await import("./demo")).demoRequest(path, body, method) as T;
  if (!Capacitor.isNativePlatform())
    throw new Error(
      "Live administrator access is available in the installed Android app only.",
    );
  const base = apiBaseUrl(import.meta.env.VITE_API_URL, import.meta.env.MODE);
  if (!base)
    throw new Error(
      "The secure backend URL has not been configured for this build.",
    );
  const requestToken = token;
  let response;
  try {
    response = await CapacitorHttp.request({
      url: `${base.replace(/\/$/, "")}/api/v1/mobile/admin/${path}`,
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
      },
      ...(body === undefined ? {} : { data: body }),
      connectTimeout: 20000,
      readTimeout: 20000,
      disableRedirects: true,
    });
  } catch {
    throw new Error(
      "Unable to reach the server. Check your connection and retry. Updates are never queued offline.",
    );
  }
  const result = response.data as {
    ok?: boolean;
    data?: T;
    error?: { message?: string };
  };
  if (response.status === 401 && requestToken && token === requestToken) {
    // The expired token may still revoke its own push subscription.
    await CapacitorHttp.request({
      url: `${base.replace(/\/$/, "")}/api/v1/mobile/admin/logout`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${requestToken}`,
      },
      data: {},
      connectTimeout: 5000,
      readTimeout: 5000,
      disableRedirects: true,
    }).catch(() => {});
    if (token === requestToken) {
      try {
        await storeToken(null);
      } finally {
        expired.forEach((callback) => callback());
      }
    }
  }
  if (response.status < 200 || response.status >= 300 || !result?.ok)
    throw new Error(
      result?.error?.message ||
        "Unable to complete this request. Refresh and try again.",
    );
  return result.data as T;
}
export async function openDesktop(path = "/") {
  const base = safeHttps(import.meta.env.VITE_ADMIN_URL);
  if (demoMode)
    throw new Error(
      "Desktop links are disabled in the demonstration. No real account or customer data is connected.",
    );
  if (!base || new URL(base).hostname.endsWith(".invalid"))
    throw new Error("The desktop dashboard URL has not been configured.");
  await Browser.open({ url: `${base.replace(/\/$/, "")}${path}` });
}
export function productImage(raw: string | null | undefined) {
  if (!raw) return null;
  if (safeHttps(raw)) return raw;
  const base = safeHttps(import.meta.env.VITE_WEBSITE_URL);
  return base && raw.startsWith("/") && !raw.startsWith("//")
    ? `${base.replace(/\/$/, "")}${raw}`
    : null;
}
