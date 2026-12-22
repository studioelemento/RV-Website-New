import type { Metadata } from "next";
import { buildPolicyMetadata, renderPolicyRoute } from "@/components/policies/policy-route";

export async function generateMetadata(): Promise<Metadata> {
  return buildPolicyMetadata("shipping-policy");
}

export default async function ShippingPolicyPage() {
  return renderPolicyRoute("shipping-policy");
}
