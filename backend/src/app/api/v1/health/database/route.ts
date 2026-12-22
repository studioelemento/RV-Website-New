import { failure, success } from "@/http/responses";
import { checkDatabase } from "@/services/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.NODE_ENV !== "development") {
    return failure(404, "NOT_FOUND", "Resource not found");
  }

  try {
    await checkDatabase();
    return success({ status: "healthy" });
  } catch {
    return failure(503, "DATABASE_UNAVAILABLE", "Database is unavailable");
  }
}
