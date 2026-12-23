import "server-only";
import { cache } from "react";

export type ApiGetResult = { ok: true; data: unknown } | { ok: false; status: number };

export const apiGetResult = cache(async (path: `/api/v1/${string}`): Promise<ApiGetResult> => {
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) return { ok: false, status: 503 };

  try {
    const response = await fetch(new URL(path, baseUrl), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { ok: false, status: response.status };
    return { ok: true, data: await response.json() };
  } catch {
    return { ok: false, status: 503 };
  }
});

export const apiGet = cache(async (path: `/api/v1/${string}`): Promise<unknown> => {
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is required");

  const response = await fetch(new URL(path, baseUrl), {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`Backend request failed (${response.status})`);

  return response.json();
});

export async function backendIsReachable(): Promise<boolean> {
  try {
    const result = await apiGet("/api/v1/health");
    return typeof result === "object" && result !== null
      && "ok" in result && result.ok === true;
  } catch {
    return false;
  }
}

export async function apiPost(path: `/api/v1/${string}`, data: unknown, origin: string) {
  const baseUrl = process.env.API_BASE_URL;
  if (!baseUrl) throw new Error("API_BASE_URL is required");

  return fetch(new URL(path, baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(data),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(7000),
  });
}
