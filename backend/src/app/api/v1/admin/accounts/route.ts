import { maxAdminBodyBytes } from "@shared/admin";
import { readBoundedJson } from "@shared/http-json";
import { getPrisma } from "@/db/client";
import {
  adminCorrelationId,
  adminFailure,
  adminSuccess,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import { provisionAdminAccount } from "@/services/admin/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "admin_accounts.read");
  if (!auth.ok) return auth.response;

  const rows = await getPrisma().adminUser.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      fullName: true,
      status: true,
      mfaEnabled: true,
      lastLoginAt: true,
      createdAt: true,
      roles: { select: { role: { select: { key: true, name: true } } } },
    },
  });

  return adminSuccess({
    items: rows.map((row) => ({
      id: row.id,
      email: row.email,
      fullName: row.fullName,
      status: row.status,
      mfaEnabled: row.mfaEnabled,
      lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      roles: row.roles.map((r) => r.role),
    })),
  });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "admin_accounts.manage");
  if (!auth.ok) return auth.response;

  const body = await readBoundedJson(request, maxAdminBodyBytes);
  if (!body.ok) return adminFailure(body.status, body.code, body.message);

  const data = body.data as Record<string, unknown> | null;
  const email = typeof data?.email === "string" ? data.email : "";
  const fullName = typeof data?.fullName === "string" ? data.fullName : "";
  const roleKeys = Array.isArray(data?.roleKeys)
    ? data.roleKeys.filter((k): k is string => typeof k === "string")
    : [];

  try {
    const res = await provisionAdminAccount({
      email,
      fullName,
      password: null,
      roleKeys,
      activateImmediately: false,
      actorId: auth.state.admin.id,
      correlationId: adminCorrelationId(request),
    });

    return adminSuccess(
      {
        admin: res.admin,
        activationRequired: true,
      },
      201,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    if (msg === "DUPLICATE_ADMIN_EMAIL") {
      return adminFailure(409, "DUPLICATE_ADMIN_EMAIL", "An administrator account with this email already exists.");
    }
    if (msg === "INVALID_ADMIN_ROLES" || msg === "INVALID_ADMIN_ACCOUNT_INPUT") {
      return adminFailure(422, "INVALID_ACCOUNT_INPUT", "Invalid administrator name, email, or role selection.");
    }
    return adminFailure(500, "ADMIN_PROVISION_FAILED", "Unable to provision administrator account.");
  }
}
