import "server-only";
import { productionAdminEnabled } from "@shared/production-features";
import { cookies } from "next/headers";
import {
  adminChallengeCookieName,
  adminChallengeHeader,
  adminSessionCookieName,
  adminSessionHeader,
  type AdminSessionStateDto,
} from "@shared/admin";

export function backendBaseUrl(): string {
  return process.env.API_BASE_URL?.trim() || "http://127.0.0.1:3001";
}

function adminOrigin(): string {
  return (process.env.ADMIN_URL?.trim() || "http://localhost:3002").replace(/\/+$/, "");
}

export function adminFeaturesEnabled(): boolean {
  return productionAdminEnabled() || process.env.NODE_ENV === "development" || process.env.ENABLE_ADMIN_PREVIEW !== "false";
}

export function adminCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function relayAdminBackend(
  path: `/api/v1/admin/${string}`,
  init: {
    method: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    includeSession?: boolean;
    includeChallenge?: boolean;
  },
): Promise<{ ok: boolean; status: number; payload: Record<string, unknown> }> {
  const cookieStore = await cookies();
  const headers: Record<string, string> = {
    Origin: adminOrigin(),
  };
  if (init.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (init.includeSession) {
    const token = cookieStore.get(adminSessionCookieName)?.value;
    if (token) headers[adminSessionHeader] = token;
  }
  if (init.includeChallenge) {
    const challenge = cookieStore.get(adminChallengeCookieName)?.value;
    if (challenge) headers[adminChallengeHeader] = challenge;
  }

  try {
    const res = await fetch(new URL(path, backendBaseUrl()), {
      method: init.method,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, payload };
  } catch {
    return {
      ok: false,
      status: 503,
      payload: { ok: false, error: { code: "BACKEND_UNAVAILABLE", message: "Backend service unavailable." } },
    };
  }
}

export async function relayAdminMultipart(
  path: `/api/v1/admin/${string}`,
  formData: FormData,
): Promise<{ ok: boolean; status: number; payload: Record<string, unknown> }> {
  const cookieStore = await cookies();
  const headers: Record<string, string> = {
    Origin: adminOrigin(),
  };
  const token = cookieStore.get(adminSessionCookieName)?.value;
  if (token) headers[adminSessionHeader] = token;

  try {
    const res = await fetch(new URL(path, backendBaseUrl()), {
      method: "POST",
      headers,
      body: formData,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, payload };
  } catch {
    return {
      ok: false,
      status: 503,
      payload: { ok: false, error: { code: "BACKEND_UNAVAILABLE", message: "Backend service unavailable." } },
    };
  }
}

export async function relayAdminBinary(
  path: `/api/v1/admin/${string}`,
): Promise<Response> {
  const cookieStore = await cookies();
  const headers: Record<string, string> = {
    Origin: adminOrigin(),
  };
  const token = cookieStore.get(adminSessionCookieName)?.value;
  if (token) headers[adminSessionHeader] = token;

  try {
    const res = await fetch(new URL(path, backendBaseUrl()), {
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => ({
        ok: false,
        error: { code: "DOWNLOAD_FAILED", message: "Unable to download document." },
      }));
      return new Response(JSON.stringify(payload), {
        status: res.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    const bytes = await res.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("content-type") || "application/octet-stream",
        "Content-Disposition": res.headers.get("content-disposition") || "attachment",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(
      JSON.stringify({ ok: false, error: { code: "BACKEND_UNAVAILABLE", message: "Backend service unavailable." } }),
      { status: 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } },
    );
  }
}

export async function getAdminServerSession(): Promise<AdminSessionStateDto | null> {
  if (!adminFeaturesEnabled()) return null;
  const cookieStore = await cookies();
  const token = cookieStore.get(adminSessionCookieName)?.value;
  if (!token) return null;

  const res = await relayAdminBackend("/api/v1/admin/auth/session", {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true || !res.payload.data) {
    return null;
  }
  return res.payload.data as AdminSessionStateDto;
}

export async function hasAdminMfaChallengeCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  return Boolean(cookieStore.get(adminChallengeCookieName)?.value);
}
