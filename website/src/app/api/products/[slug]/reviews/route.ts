import { NextResponse } from "next/server";
import { maxReviewBodyBytes } from "@shared/reviews";
import { readBoundedJson } from "@shared/http-json";
import { apiGetResult, apiPost } from "@/lib/api";
import { isValidProductSlug } from "@/lib/catalogue";
import { reviewSubmissionEnabled } from "@/lib/review-preview";

const headers = { "Cache-Control": "no-store" };
const validSorts = new Set(["newest", "oldest", "highest", "lowest"]);
const unavailable = "We couldn’t save your review right now. Please try again.";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (process.env.NODE_ENV !== "development" && process.env.ENABLE_SITE_PREVIEW !== "true") {
    return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Resource not found." } }, { status: 404, headers });
  }

  const { slug } = await params;
  if (!isValidProductSlug(slug)) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_QUERY", message: "Invalid product identifier." } }, { status: 400, headers });
  }

  const url = new URL(request.url);
  const pageRaw = url.searchParams.get("page") ?? "1";
  const limitRaw = url.searchParams.get("limit") ?? "6";
  const sort = url.searchParams.get("sort") ?? "newest";

  if (!/^[1-9][0-9]{0,2}$/.test(pageRaw) || Number(pageRaw) > 500
    || !/^[1-9][0-9]{0,2}$/.test(limitRaw) || Number(limitRaw) > 50
    || !validSorts.has(sort)) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_QUERY", message: "Invalid review query parameters." } }, { status: 400, headers });
  }

  const result = await apiGetResult(
    `/api/v1/products/${encodeURIComponent(slug)}/reviews?page=${pageRaw}&limit=${limitRaw}&sort=${sort}`,
  );

  if (!result.ok) {
    if (result.status === 404) {
      return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Product not found." } }, { status: 404, headers });
    }
    return NextResponse.json({ ok: false, error: { code: "UNAVAILABLE", message: "Reviews are temporarily unavailable." } }, { status: 503, headers });
  }

  return NextResponse.json(result.data, { status: 200, headers });
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!reviewSubmissionEnabled()) {
    return NextResponse.json({ ok: false, error: { message: "Resource not found." } }, { status: 404, headers });
  }

  const expectedOrigin = process.env.WEBSITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (!expectedOrigin || request.headers.get("origin") !== expectedOrigin) {
    return NextResponse.json({ ok: false, error: { message: "Please submit your review from the product page." } }, { status: 403, headers });
  }

  const { slug } = await params;
  if (!isValidProductSlug(slug)) {
    return NextResponse.json({ ok: false, error: { message: "Product not found." } }, { status: 404, headers });
  }

  const body = await readBoundedJson(request, maxReviewBodyBytes);
  if (!body.ok) {
    return NextResponse.json({ ok: false, error: { message: body.message } }, { status: body.status, headers });
  }

  try {
    const upstream = await apiPost(`/api/v1/products/${encodeURIComponent(slug)}/reviews`, body.data, expectedOrigin);
    const result = await upstream.json();
    const responseHeaders = new Headers(headers);
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter && /^\d+$/.test(retryAfter)) responseHeaders.set("Retry-After", retryAfter);

    if (upstream.ok && result?.ok === true && result.data?.submitted === true && result.data?.status === "PENDING") {
      return NextResponse.json(
        { ok: true, data: { submitted: true, status: "PENDING" } },
        { status: upstream.status, headers: responseHeaders },
      );
    }

    if (
      [400, 403, 404, 409, 413, 415, 422, 429, 503].includes(upstream.status)
      && result?.ok === false
      && typeof result.error?.message === "string"
    ) {
      return NextResponse.json(
        { ok: false, error: { code: result.error.code, message: result.error.message, fields: result.error.fields } },
        { status: upstream.status, headers: responseHeaders },
      );
    }

    return NextResponse.json({ ok: false, error: { message: unavailable } }, { status: 503, headers: responseHeaders });
  } catch {
    return NextResponse.json({ ok: false, error: { message: unavailable } }, { status: 503, headers });
  }
}
