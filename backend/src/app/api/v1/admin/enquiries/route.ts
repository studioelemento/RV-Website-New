import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import {
  addAdminEnquiryNote,
  listAdminEnquiries,
  updateAdminEnquiry,
} from "@/services/admin/enquiries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "enquiries.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const items = await listAdminEnquiries({
    status: url.searchParams.get("status") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
  });
  return adminSuccess({ items });
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "enquiries.manage");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as { id?: string; status?: string; legalHold?: boolean };
  if (!body.id) return adminFailure(400, "MISSING_ID", "Enquiry id is required.");
  const res = await updateAdminEnquiry(
    body.id,
    { status: body.status, legalHold: body.legalHold },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ updated: true });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "enquiries.manage");
  if (!auth.ok) return auth.response;

  const body = (await request.json()) as { id?: string; content?: string };
  if (!body.id || !body.content) {
    return adminFailure(400, "MISSING_FIELDS", "Enquiry id and note content are required.");
  }
  const res = await addAdminEnquiryNote(body.id, body.content, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ created: true }, 201);
}
