import { handleMobileRequest } from "@/services/mobile/api";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function handler(request: Request, context: Context) {
  const { path } = await context.params;
  return handleMobileRequest(request, path);
}
export { handler as GET, handler as POST, handler as DELETE, handler as PATCH, handler as PUT };
