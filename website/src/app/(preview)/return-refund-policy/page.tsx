import type { Metadata } from "next";
import { buildPolicyMetadata, renderPolicyRoute } from "@/components/policies/policy-route";

export async function generateMetadata(): Promise<Metadata> {
  return buildPolicyMetadata("return-refund-policy");
}

export default async function ReturnRefundPolicyPage() {
  return renderPolicyRoute("return-refund-policy");
}
