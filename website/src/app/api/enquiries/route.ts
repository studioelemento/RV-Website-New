import { maxEnquiryBodyBytes } from "@shared/enquiries";
import { readBoundedJson } from "@shared/http-json";
import { apiPost } from "@/lib/api";
import { enquiryPreviewEnabled } from "@/lib/enquiry-preview";

const unavailable = "We couldn’t save your enquiry. Please try again.";

function failure(status: number, message: string) {
  return Response.json({ ok: false, error: { message } }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!enquiryPreviewEnabled()) return failure(404, "Resource not found.");
  const expectedOrigin = process.env.WEBSITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (!expectedOrigin || request.headers.get("origin") !== expectedOrigin) {
    return failure(403, "Please submit the enquiry from the Contact page.");
  }

  const body = await readBoundedJson(request, maxEnquiryBodyBytes);
  if (!body.ok) return failure(body.status, body.message);

  try {
    const upstream = await apiPost("/api/v1/enquiries", body.data, expectedOrigin);
    const result = await upstream.json();
    const headers = new Headers({ "Cache-Control": "no-store" });
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter && /^\d+$/.test(retryAfter)) headers.set("Retry-After", retryAfter);

    if (upstream.ok && result?.ok === true && /^RVB-\d{8}-[A-F0-9]{16}$/.test(result.data?.reference)) {
      return Response.json({ ok: true, data: { reference: result.data.reference } }, { status: upstream.status, headers });
    }
    if ([400, 403, 409, 413, 415, 422, 429, 503].includes(upstream.status) &&
        result?.ok === false && typeof result.error?.message === "string") {
      return Response.json({ ok: false, error: { message: result.error.message, fields: result.error.fields } },
        { status: upstream.status, headers });
    }
    return failure(503, unavailable);
  } catch {
    return failure(503, unavailable);
  }
}
