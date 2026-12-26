import * as SecureStore from "expo-secure-store";

const key = "rvbrothers.mobile.session";
let sessionToken: string | null = null;
let expired: (() => void) | undefined;
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
export function onSessionExpired(handler: () => void) { expired = handler; return () => { expired = undefined; }; }
export async function restoreToken() { sessionToken = await SecureStore.getItemAsync(key); return sessionToken; }
export async function storeToken(token: string | null) {
  if (token) await SecureStore.setItemAsync(key, token);
  else await SecureStore.deleteItemAsync(key);
  sessionToken = token;
}
export function configuredApiUrl() {
  const raw = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!raw) throw new ApiError("The app server URL has not been configured in this build.", 0);
  const url = new URL(raw);
  if (url.username || url.password || (url.protocol !== "https:" && !(__DEV__ && url.protocol === "http:"))) throw new ApiError("A secure server URL is required.", 0);
  return raw;
}
export async function api<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${configuredApiUrl()}/api/v1/mobile/admin/${path}`, {
      method, headers: { Accept: "application/json", "Content-Type": "application/json", ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal,
    });
    const result = await response.json() as { ok: boolean; data: T; error?: { message: string } };
    if (!response.ok || !result.ok) {
      if (response.status === 401 && sessionToken) {
        // Stop the subscription when a connected client discovers session expiry.
        await fetch(`${configuredApiUrl()}/api/v1/mobile/admin/logout`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionToken}` }, body: "{}", signal: controller.signal }).catch(() => {});
        await storeToken(null); expired?.();
      }
      throw new ApiError(result.error?.message ?? "Unable to complete this request.", response.status);
    }
    return result.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Unable to reach the server. Check your connection and try again.", 0);
  } finally { clearTimeout(timeout); }
}
