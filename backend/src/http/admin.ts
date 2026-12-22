import "server-only";
import { randomUUID } from "node:crypto";
import {
  adminChallengeHeader,
  adminSessionHeader,
  type AdminPermissionKey,
  type AdminSessionStateDto,
} from "@shared/admin";
import { failure, success } from "@/http/responses";
import {
  adminBackendEnabled,
  getAllowedAdminOrigin,
} from "@/security/admin-config";
import { validateAdminSession } from "@/services/admin/auth";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { hasAdminPermission } from "@/services/admin/permissions";

export function adminCorrelationId(request: Request): string {
  return request.headers.get("x-request-id")?.slice(0, 64) || randomUUID();
}

export function guardAdminRequest(request: Request, isMutation: boolean): Response | null {
  if (!adminBackendEnabled()) {
    return failure(404, "NOT_FOUND", "Not found");
  }
  if (isMutation) {
    const origin = request.headers.get("origin");
    const expectedOrigin = getAllowedAdminOrigin();
    if (!origin || origin !== expectedOrigin) {
      return failure(403, "FORBIDDEN_ORIGIN", "Cross-origin admin request rejected.");
    }
  }
  return null;
}

export function readAdminSessionToken(request: Request): string | null {
  const token = request.headers.get(adminSessionHeader)?.trim();
  return token && token.length >= 32 && token.length <= 128 ? token : null;
}

export function readAdminChallengeToken(request: Request): string | null {
  const token = request.headers.get(adminChallengeHeader)?.trim();
  return token && token.length >= 32 && token.length <= 128 ? token : null;
}

export async function requireAuthenticatedAdmin(
  request: Request,
  requiredPermission?: AdminPermissionKey,
): Promise<{ ok: true; state: AdminSessionStateDto; sessionToken: string } | { ok: false; response: Response }> {
  const token = readAdminSessionToken(request);
  if (!token) {
    return {
      ok: false,
      response: failure(401, "ADMIN_UNAUTHENTICATED", "Administrator authentication required."),
    };
  }
  const state = await validateAdminSession(token);
  if (!state) {
    return {
      ok: false,
      response: failure(401, "ADMIN_SESSION_EXPIRED", "Your administrator session has expired or been revoked."),
    };
  }
  if (requiredPermission && !hasAdminPermission(state.admin, requiredPermission)) {
    await recordAdminAuditEvent({
      adminUserId: state.admin.id,
      actorEmail: state.admin.email,
      eventType: "ADMIN_PERMISSION_DENIED",
      outcome: "DENIED",
      correlationId: adminCorrelationId(request),
      metadata: { requiredPermission },
    });
    return {
      ok: false,
      response: failure(403, "ADMIN_FORBIDDEN", "You do not have permission to perform this action."),
    };
  }
  return { ok: true, state, sessionToken: token };
}

export { failure as adminFailure, success as adminSuccess };
