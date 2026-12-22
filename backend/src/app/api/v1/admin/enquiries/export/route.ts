import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { exportAdminEnquiriesCsv } from "@/services/admin/enquiries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "enquiries.read");
  if (!auth.ok) return auth.response;

  const csv = await exportAdminEnquiriesCsv();
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="rv-brothers-enquiries.csv"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
