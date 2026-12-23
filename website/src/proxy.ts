import { NextResponse, type NextRequest } from "next/server";

type RedirectRule = { sourcePath: string; targetPath: string; statusCode: 301 | 308 };

let cachedRules: { expiresAt: number; rules: RedirectRule[] } | null = null;
let pendingRules: Promise<RedirectRule[]> | null = null;

function backendBaseUrl(): string {
  return process.env.API_BASE_URL?.trim() || "http://127.0.0.1:3001";
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1) return pathname.replace(/\/+$/, "");
  return pathname;
}

function isSafeRedirectTarget(target: string): boolean {
  if (target.startsWith("/") && !target.startsWith("//")) return true;
  try {
    return new URL(target).protocol === "https:";
  } catch {
    return false;
  }
}

async function fetchActiveRedirects(): Promise<RedirectRule[]> {
  if (cachedRules && cachedRules.expiresAt > Date.now()) return cachedRules.rules;
  if (pendingRules) return pendingRules;
  pendingRules = refreshActiveRedirects();
  try {
    return await pendingRules;
  } finally {
    pendingRules = null;
  }
}

async function refreshActiveRedirects(): Promise<RedirectRule[]> {
  const now = Date.now();
  if (cachedRules && cachedRules.expiresAt > now) return cachedRules.rules;
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/website/redirects`, {
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return cachedRules?.rules ?? [];
    const json = (await res.json().catch(() => null)) as { ok?: boolean; redirects?: RedirectRule[] } | null;
    const rules = json?.ok === true && Array.isArray(json.redirects) ? json.redirects : [];
    // Short 15-second TTL balances live admin redirect updates with minimal backend overhead
    cachedRules = { expiresAt: now + 15_000, rules };
    return rules;
  } catch {
    return cachedRules?.rules ?? [];
  }
}

/**
 * Next.js 16 proxy executing admin-managed permanent URL redirects (301/308).
 * Safely bypasses system, API, preview, media, and static asset routes.
 */
export async function proxy(request: NextRequest) {
  const pathname = normalizePath(request.nextUrl.pathname);

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/cms-preview/") ||
    pathname.startsWith("/shop/preview/") ||
    pathname.startsWith("/media/") ||
    /\.[a-z0-9]{1,8}$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const rules = await fetchActiveRedirects();
  const match = rules.find((r) => normalizePath(r.sourcePath) === pathname);
  if (!match || !isSafeRedirectTarget(match.targetPath)) {
    return NextResponse.next();
  }

  const destination = match.targetPath.startsWith("/")
    ? new URL(match.targetPath, request.url)
    : match.targetPath;

  return NextResponse.redirect(destination, match.statusCode === 301 ? 301 : 308);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png).*)"],
};
