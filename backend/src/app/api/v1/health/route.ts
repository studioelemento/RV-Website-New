import { success } from "@/http/responses";

export const runtime = "nodejs";

export function GET() {
  return success({ status: "healthy" });
}
