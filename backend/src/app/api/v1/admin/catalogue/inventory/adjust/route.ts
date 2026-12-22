import {
  adminCorrelationId,
  guardAdminRequest,
  requireAuthenticatedAdmin,
} from "@/http/admin";
import {
  adminCatalogueError,
  adminFailure,
  adminSuccess,
  readAdminCatalogueJson,
} from "@/http/admin-catalogue";
import { adjustVariantInventory } from "@/services/admin/catalogue-inventory";
import type {
  AdminInventoryAdjustmentMode,
  AdminInventoryReasonCode,
} from "@shared/admin-catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;

  const auth = await requireAuthenticatedAdmin(request, "inventory.adjust");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    variantId?: string;
    mode?: AdminInventoryAdjustmentMode;
    quantity?: number;
    reason?: AdminInventoryReasonCode;
    notes?: string;
    enableStockManagement?: boolean;
    lowStockThreshold?: number | null;
    expectedUpdatedAt?: string | null;
  }>(request);

  if (
    !body ||
    !body.variantId ||
    (body.mode !== "INCREASE" && body.mode !== "DECREASE" && body.mode !== "SET_COUNT") ||
    typeof body.quantity !== "number" ||
    !body.reason
  ) {
    return adminFailure(400, "INVALID_PAYLOAD", "Invalid stock adjustment payload.");
  }

  const res = await adjustVariantInventory(
    {
      variantId: body.variantId,
      mode: body.mode,
      quantity: body.quantity,
      reason: body.reason,
      notes: body.notes,
      enableStockManagement: body.enableStockManagement,
      lowStockThreshold: body.lowStockThreshold,
      expectedUpdatedAt: body.expectedUpdatedAt,
    },
    {
      adminUserId: auth.state.admin.id,
      actorEmail: auth.state.admin.email,
      correlationId: adminCorrelationId(request),
    },
  );

  if (!res.ok) return adminCatalogueError(res);

  return adminSuccess({ item: res.item, movement: res.movement });
}
