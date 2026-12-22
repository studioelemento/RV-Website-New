import type { Metadata } from "next";
import { buildPolicyMetadata, renderPolicyRoute } from "@/components/policies/policy-route";

export async function generateMetadata(): Promise<Metadata> {
  return buildPolicyMetadata("privacy-policy");
}

export default async function PrivacyPolicyPage() {
  return renderPolicyRoute("privacy-policy");
}
