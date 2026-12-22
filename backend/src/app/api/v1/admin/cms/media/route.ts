import { adminCorrelationId, guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminFailure, adminSuccess } from "@/http/admin-catalogue";
import {
  archiveMediaAssetSafely,
  listMediaLibraryAssets,
  uploadWebsiteMediaAsset,
} from "@/services/cms/media-library";
import { mediaUploadLimits } from "@/services/storage/media-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "media.read");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const items = await listMediaLibraryAssets({
    scope: url.searchParams.get("scope") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    includeArchived: url.searchParams.get("includeArchived") === "1",
  });
  return adminSuccess({ items });
}

export async function POST(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "media.manage");
  if (!auth.ok) return auth.response;

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return adminFailure(415, "UNSUPPORTED_MEDIA_TYPE", "Upload requires multipart/form-data.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return adminFailure(400, "INVALID_MULTIPART", "Could not parse uploaded form data.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return adminFailure(422, "MEDIA_FILE_REQUIRED", "Select an image file to upload.");
  }
  if (file.size > mediaUploadLimits.maxBytes) {
    return adminFailure(422, "FILE_TOO_LARGE", "Image exceeds the maximum upload size of 5 MB.");
  }

  const alt = typeof form.get("alt") === "string" ? String(form.get("alt")) : "";
  const caption = typeof form.get("caption") === "string" ? String(form.get("caption")) : null;
  const scopeRaw = typeof form.get("scope") === "string" ? String(form.get("scope")) : "WEBSITE";
  const scope = scopeRaw === "CATALOGUE" ? "CATALOGUE" : "WEBSITE";

  const buffer = Buffer.from(await file.arrayBuffer());
  const res = await uploadWebsiteMediaAsset(
    {
      buffer,
      originalFilename: file.name || "website-media",
      declaredMimeType: file.type || "",
      alt,
      caption,
      scope,
    },
    { admin: auth.state.admin, correlationId: adminCorrelationId(request) },
  );
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ asset: res.asset, deduplicated: res.deduplicated }, res.deduplicated ? 200 : 201);
}

export async function DELETE(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "media.manage");
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!id) return adminFailure(400, "MISSING_ID", "Media asset id is required.");

  const res = await archiveMediaAssetSafely(id, {
    admin: auth.state.admin,
    correlationId: adminCorrelationId(request),
  });
  if (!res.ok) return adminFailure(res.status, res.code, res.message);
  return adminSuccess({ archived: true });
}
