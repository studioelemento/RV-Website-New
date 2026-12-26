import "server-only";
import { adminSessionCookieName, type AdminSessionStateDto } from "@shared/admin";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminFeaturesEnabled, getAdminServerSession } from "./backend-relay";
import { satisfiesRequirement, type AdminPermissionRequirement } from "./navigation";

export async function requireAdminShellSession(): Promise<AdminSessionStateDto> {
  if (!adminFeaturesEnabled()) {
    redirect("/login");
  }

  const session = await getAdminServerSession();
  const mfaRequired = process.env.ADMIN_MFA_REQUIRED === "true";
  if (!session || !session.authenticated || (mfaRequired && !session.admin.mfaEnabled)) {
    const cookieStore = await cookies();
    if (cookieStore.get(adminSessionCookieName)?.value) {
      redirect("/session-expired");
    }
    redirect("/login");
  }

  return session;
}

export async function checkAdminRoutePermission(
  requirement: AdminPermissionRequirement,
): Promise<
  | { allowed: true; session: AdminSessionStateDto }
  | { allowed: false; session: AdminSessionStateDto }
> {
  const session = await requireAdminShellSession();
  if (!satisfiesRequirement(session.admin.permissions, requirement)) {
    return { allowed: false, session };
  }
  return { allowed: true, session };
}
