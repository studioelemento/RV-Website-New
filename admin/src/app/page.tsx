import { redirect } from "next/navigation";
import { getAdminServerSession } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  const session = await getAdminServerSession();
  if (session?.authenticated) {
    redirect(resolveFirstAccessibleAdminRoute(session.admin));
  }
  redirect("/login");
}
