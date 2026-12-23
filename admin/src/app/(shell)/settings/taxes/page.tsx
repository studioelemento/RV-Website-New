import Link from "next/link";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tax Settings | RV Brothers Admin" };

type TaxOverview = { supplierStateCode: string | null; truncated: boolean; products: { id: string; name: string; purchaseEnabled: boolean; hsnValid: boolean; gstValid: boolean }[] | null };

export default async function SettingsTaxesPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["tax.read"] });
  if (!gate.allowed) return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  const result = await relayAdminBackend("/api/v1/admin/settings/taxes", { method: "GET", includeSession: true });
  const data = result.ok && result.payload.ok === true ? result.payload.data as TaxOverview : null;
  const incomplete = data?.products?.filter((p) => !p.hsnValid || !p.gstValid) ?? [];
  return <div>
    <AdminPageHeader title="Taxes" description="Review supplier state configuration and product tax information." />
    {!data ? <AdminSectionPanel><p role="alert">Tax information is currently unavailable. Please try again later.</p></AdminSectionPanel> : <>
      <AdminSectionPanel title="Supplier state" description="Used for GST calculations; confirm registration details with your accountant.">
        <p>{data.supplierStateCode ? <>Configured state code: <strong>{data.supplierStateCode}</strong></> : <strong>Supplier state is not configured.</strong>}</p>
        <p>The effective code comes from the backend environment. Invoice settings are managed separately.</p>
      </AdminSectionPanel>
      <div style={{ marginTop: "1rem" }}><AdminSectionPanel title="Product tax information" description="Checks whether each product has a valid HSN format and GST rate. This does not verify tax correctness.">
        {data.products === null ? <p>Product details require product viewing permission.</p> : <>
          <p>{incomplete.length} of {data.products.length} {data.truncated ? "checked " : ""}products need tax information.</p>
          {data.truncated ? <p>Only the first 500 products are checked here; review the remaining products in the catalogue.</p> : null}
          {incomplete.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>HSN</th><th>GST rate</th><th>Purchasing</th></tr></thead><tbody>
            {incomplete.map((p) => <tr key={p.id}><td><Link href={`/products/${encodeURIComponent(p.id)}/edit`}>{p.name}</Link></td><td>{p.hsnValid ? "Provided" : "Missing or invalid"}</td><td>{p.gstValid ? "Provided" : "Missing or invalid"}</td><td>{p.purchaseEnabled ? "Enabled" : "Disabled"}</td></tr>)}
          </tbody></table></div> : <p>No missing or invalid tax fields found in the products checked.</p>}
        </>}
      </AdminSectionPanel></div>
    </>}
  </div>;
}
