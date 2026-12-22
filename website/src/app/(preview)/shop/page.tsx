import { redirect } from "next/navigation";
import { requireSitePreview } from "@/lib/preview";

export default async function Page() {
  await requireSitePreview();
  redirect("/#products");
}
