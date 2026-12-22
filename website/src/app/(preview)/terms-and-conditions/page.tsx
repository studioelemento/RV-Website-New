import type { Metadata } from "next";
import { buildPolicyMetadata, renderPolicyRoute } from "@/components/policies/policy-route";

export async function generateMetadata(): Promise<Metadata> {
  return buildPolicyMetadata("terms-and-conditions");
}

export default async function TermsAndConditionsPage() {
  return renderPolicyRoute("terms-and-conditions");
}
