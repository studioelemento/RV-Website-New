import "server-only";
import { adminFailure, adminSuccess } from "@/http/admin";

const MAX_CATALOGUE_JSON_BYTES = 256 * 1024;

export async function readAdminCatalogueJson<T>(request: Request): Promise<T | null> {
  const lenHeader = request.headers.get("content-length");
  if (lenHeader && Number(lenHeader) > MAX_CATALOGUE_JSON_BYTES) {
    return null;
  }
  try {
    const text = await request.text();
    if (!text || Buffer.byteLength(text, "utf8") > MAX_CATALOGUE_JSON_BYTES) {
      return null;
    }
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function adminCatalogueError(err: {
  status: number;
  code: string;
  message: string;
  issues?: unknown;
}) {
  return Response.json(
    {
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.issues ? { issues: err.issues } : {}),
      },
    },
    { status: err.status, headers: { "Cache-Control": "no-store" } },
  );
}

export { adminFailure, adminSuccess };
