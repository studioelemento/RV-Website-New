import type { BusinessRegistrationCategory } from "@shared/admin-phase9b";
import { guardAdminRequest, requireAuthenticatedAdmin } from "@/http/admin";
import { adminCatalogueError, adminSuccess, readAdminCatalogueJson } from "@/http/admin-catalogue";
import { getSupplierInvoiceSettingsDto, updateSupplierInvoiceSettings } from "@/services/admin/invoices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardAdminRequest(request, false);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.read");
  if (!auth.ok) return auth.response;
  return adminSuccess(await getSupplierInvoiceSettingsDto());
}

export async function PATCH(request: Request) {
  const blocked = guardAdminRequest(request, true);
  if (blocked) return blocked;
  const auth = await requireAuthenticatedAdmin(request, "invoices.issue");
  if (!auth.ok) return auth.response;

  const body = await readAdminCatalogueJson<{
    legalBusinessName?: string | null;
    tradingName?: string | null;
    registeredAddressLine1?: string | null;
    registeredAddressLine2?: string | null;
    city?: string | null;
    stateCode?: string | null;
    stateName?: string | null;
    postalCode?: string | null;
    gstin?: string | null;
    pan?: string | null;
    registrationCategory?: BusinessRegistrationCategory;
    contactEmail?: string | null;
    contactPhone?: string | null;
    websiteUrl?: string | null;
    invoiceSeriesPrefix?: string;
    creditNoteSeriesPrefix?: string;
    eInvoicingApplicable?: boolean;
    hsnMinDigits?: number;
    footerNote?: string | null;
    issuanceEnabled?: boolean;
  }>(request);
  if (!body) return adminCatalogueError({ status: 400, code: "INVALID_JSON", message: "Invalid JSON body." });

  const result = await updateSupplierInvoiceSettings(body, { admin: auth.state.admin });
  if (!result.ok) return adminCatalogueError(result);
  return adminSuccess(result.settings);
}
