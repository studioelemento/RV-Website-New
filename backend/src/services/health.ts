import "server-only";
import { getPrisma } from "@/db/client";

export async function checkDatabase() {
  await getPrisma().$queryRaw`SELECT 1`;
}
