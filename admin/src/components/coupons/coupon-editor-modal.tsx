"use client";

import {
  computeCouponPreview,
  validateCouponSavePayload,
  type AdminCouponDetailDto,
  type AdminCouponDiscountType,
  type AdminCouponSavePayload,
  type AdminCouponScope,
} from "@shared/admin-coupons";
import { Calculator, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  AdminButton,
  AdminModalDialog,
  AdminNumberInput,
  AdminTextarea,
  AdminTextInput,
  useAdminToast,
} from "@/components/ui";

type CouponEditorModalProps = {
  open: boolean;
  coupon: AdminCouponDetailDto | null;
  availableProducts: { id: string; name: string; slug: string; publication: string }[];
  availableCategories: { id: string; name: string; slug: string }[];
  includeFixtures: boolean;
  onClose: () => void;
  onSaved: () => void;
};

function toLocalDateTimeValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CouponEditorModal({
  open,
  coupon,
  availableProducts,
  availableCategories,
  includeFixtures,
  onClose,
  onSaved,
}: CouponEditorModalProps) {
  const { pushToast } = useAdminToast();
  const isEditing = coupon !== null;

  const [code, setCode] = useState(() => coupon?.code ?? "");
  const [description, setDescription] = useState(() => coupon?.description ?? "");
  const [statusMode, setStatusMode] = useState<"DRAFT" | "INACTIVE" | "ACTIVE">(() =>
    coupon ? (coupon.isDraft ? "DRAFT" : coupon.isActive ? "ACTIVE" : "INACTIVE") : "INACTIVE",
  );
  const [discountType, setDiscountType] = useState<AdminCouponDiscountType>(
    () => coupon?.discountType ?? "FIXED",
  );
  const [discountValue, setDiscountValue] = useState(() => coupon?.discountValue ?? "50");
  const [maxDiscountInr, setMaxDiscountInr] = useState(() => coupon?.maxDiscountInr ?? "");
  const [minPurchaseInr, setMinPurchaseInr] = useState(() => coupon?.minPurchaseInr ?? (coupon ? "" : "400"));
  const [scope, setScope] = useState<AdminCouponScope>(() => coupon?.scope ?? "ALL");
  const [productIds, setProductIds] = useState<string[]>(() => coupon?.productIds ?? []);
  const [categoryIds, setCategoryIds] = useState<string[]>(() => coupon?.categoryIds ?? []);
  const [productFilter, setProductFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [startsAtLocal, setStartsAtLocal] = useState(() => toLocalDateTimeValue(coupon?.startsAt));
  const [noExpiry, setNoExpiry] = useState(() => (coupon ? !coupon.endsAt : true));
  const [endsAtLocal, setEndsAtLocal] = useState(() => toLocalDateTimeValue(coupon?.endsAt));
  const [usageLimit, setUsageLimit] = useState(() =>
    coupon && coupon.usageLimit !== null ? String(coupon.usageLimit) : "",
  );
  const [perCustomerUsageLimit, setPerCustomerUsageLimit] = useState(() =>
    coupon && coupon.perCustomerUsageLimit !== null ? String(coupon.perCustomerUsageLimit) : "",
  );
  const [sampleSubtotal, setSampleSubtotal] = useState("1000");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const preview = useMemo(
    () =>
      computeCouponPreview({
        discountType,
        discountValue,
        maxDiscountInr: discountType === "PERCENTAGE" ? maxDiscountInr : null,
        minPurchaseInr,
        eligibleSubtotalInr: sampleSubtotal,
      }),
    [discountType, discountValue, maxDiscountInr, minPurchaseInr, sampleSubtotal],
  );

  const filteredProducts = useMemo(() => {
    const q = productFilter.trim().toLowerCase();
    return q
      ? availableProducts.filter((p) => p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
      : availableProducts;
  }, [availableProducts, productFilter]);

  const filteredCategories = useMemo(() => {
    const q = categoryFilter.trim().toLowerCase();
    return q
      ? availableCategories.filter((c) => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q))
      : availableCategories;
  }, [availableCategories, categoryFilter]);

  async function handleSubmit() {
    const parsedUsage = usageLimit.trim() ? Number(usageLimit.trim()) : null;
    const parsedPerCust = perCustomerUsageLimit.trim() ? Number(perCustomerUsageLimit.trim()) : null;

    const payload: AdminCouponSavePayload = {
      code: code.trim().toUpperCase(),
      description: description.trim() || null,
      discountType,
      discountValue: discountValue.trim(),
      maxDiscountInr: discountType === "PERCENTAGE" && maxDiscountInr.trim() ? maxDiscountInr.trim() : null,
      minPurchaseInr: minPurchaseInr.trim() || null,
      isDraft: statusMode === "DRAFT",
      isActive: statusMode === "ACTIVE",
      startsAt: startsAtLocal ? new Date(startsAtLocal).toISOString() : null,
      endsAt: !noExpiry && endsAtLocal ? new Date(endsAtLocal).toISOString() : null,
      usageLimit: parsedUsage !== null && Number.isFinite(parsedUsage) ? parsedUsage : usageLimit.trim() ? -1 : null,
      perCustomerUsageLimit:
        parsedPerCust !== null && Number.isFinite(parsedPerCust)
          ? parsedPerCust
          : perCustomerUsageLimit.trim()
            ? -1
            : null,
      scope,
      productIds,
      categoryIds,
      expectedUpdatedAt: coupon?.updatedAt ?? null,
    };

    const checked = validateCouponSavePayload(payload);
    if (!checked.ok) {
      const nextErr: Record<string, string> = {};
      for (const issue of checked.issues) {
        nextErr[issue.field] = issue.message;
      }
      setFieldErrors(nextErr);
      pushToast({
        title: "Validation error",
        description: checked.issues[0]?.message || "Correct the highlighted coupon fields.",
        tone: "warning",
      });
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const qs = includeFixtures && !isEditing ? "?fixturePreview=1" : "";
      const url = isEditing ? `/api/coupons/${encodeURIComponent(coupon!.id)}` : `/api/coupons${qs}`;
      const res = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checked.data),
      });
      const json = await res.json();
      if (!res.ok || json?.ok !== true) {
        const nextErr: Record<string, string> = {};
        if (Array.isArray(json?.error?.issues)) {
          for (const issue of json.error.issues as { field: string; message: string }[]) {
            nextErr[issue.field] = issue.message;
          }
          setFieldErrors(nextErr);
        }
        pushToast({
          title: "Save failed",
          description: json?.error?.message || "Could not save coupon.",
          tone: "danger",
        });
        return;
      }

      pushToast({
        title: isEditing ? "Coupon updated" : "Coupon created",
        description: `Coupon "${checked.data.code}" saved cleanly.`,
        tone: "success",
      });
      onSaved();
      onClose();
    } catch {
      pushToast({ title: "Network error", description: "Could not save coupon.", tone: "danger" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminModalDialog
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit Coupon: ${coupon!.code}` : "Create Discount Coupon"}
      description="Merchandise discounts apply cleanly to eligible GST-inclusive product totals without altering weight-based shipping charges."
      size="lg"
      footer={
        <>
          <AdminButton variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </AdminButton>
          <AdminButton variant="primary" size="sm" loading={saving} onClick={() => void handleSubmit()}>
            {isEditing ? "Save changes" : "Create coupon"}
          </AdminButton>
        </>
      }
    >
      <div className="admin-detail-grid">
        {/* GENERAL */}
        <section className="admin-detail-section">
          <h3>1. General</h3>
          <div className="admin-form-grid-2">
            <AdminTextInput
              id="coupon-code"
              label="Coupon code"
              required
              value={code}
              disabled={Boolean(coupon && !coupon.canEditCode)}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. WELCOME50"
              hint={
                coupon && !coupon.canEditCode
                  ? "Locked because redemption history exists. Duplicate to create a new code."
                  : "Uppercase letters, numbers, hyphens, or underscores (case-insensitive at checkout)."
              }
              error={fieldErrors.code}
            />

            <div className="admin-field">
              <label className="admin-label" htmlFor="coupon-status-mode">Activation status</label>
              <select
                id="coupon-status-mode"
                className="admin-input"
                disabled={Boolean(coupon?.archivedAt)}
                value={statusMode}
                onChange={(e) => setStatusMode(e.target.value as "DRAFT" | "INACTIVE" | "ACTIVE")}
              >
                <option value="DRAFT">Draft (internal setup)</option>
                <option value="INACTIVE">Inactive (paused)</option>
                <option value="ACTIVE">Active (eligible within validity dates)</option>
              </select>
              {coupon?.archivedAt ? (
                <p style={{ margin: 0, fontSize: "0.78rem", color: "var(--admin-muted)" }}>
                  Archived coupons must be restored before activation.
                </p>
              ) : null}
            </div>
          </div>

          <div style={{ marginTop: "0.75rem" }}>
            <AdminTextarea
              id="coupon-description"
              label="Internal description (optional)"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief note explaining the promotional purpose or target audience…"
              error={fieldErrors.description}
            />
          </div>
        </section>

        {/* DISCOUNT & PREVIEW */}
        <section className="admin-detail-section">
          <h3>2. Discount &amp; Calculation Preview</h3>
          <div className="admin-form-grid-2">
            <div className="admin-field">
              <label className="admin-label" htmlFor="coupon-discount-type">Discount type</label>
              <select
                id="coupon-discount-type"
                className="admin-input"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as AdminCouponDiscountType)}
              >
                <option value="FIXED">Fixed INR amount (₹)</option>
                <option value="PERCENTAGE">Percentage discount (%)</option>
              </select>
            </div>

            <AdminTextInput
              id="coupon-discount-value"
              label={discountType === "FIXED" ? "Discount amount (INR ₹)" : "Discount percentage (%)"}
              required
              inputMode="decimal"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder={discountType === "FIXED" ? "50.00" : "10"}
              error={fieldErrors.discountValue}
            />

            {discountType === "PERCENTAGE" ? (
              <AdminTextInput
                id="coupon-max-discount"
                label="Maximum discount cap (INR ₹, optional)"
                inputMode="decimal"
                value={maxDiscountInr}
                onChange={(e) => setMaxDiscountInr(e.target.value)}
                placeholder="No maximum cap"
                error={fieldErrors.maxDiscountInr}
              />
            ) : null}

            <AdminTextInput
              id="coupon-min-purchase"
              label="Minimum eligible product subtotal (INR ₹, optional)"
              inputMode="decimal"
              value={minPurchaseInr}
              onChange={(e) => setMinPurchaseInr(e.target.value)}
              placeholder="No minimum"
              error={fieldErrors.minPurchaseInr}
            />
          </div>

          <div className="admin-coupon-preview-box" style={{ marginTop: "0.85rem" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.82rem", fontWeight: 700, color: "#1d5133" }}>
                <Calculator size={15} aria-hidden="true" />
                Live Discount Calculation Preview
              </span>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.8rem" }}>
                Sample eligible subtotal (₹):
                <input
                  type="number"
                  min={0}
                  step="10"
                  aria-label="Sample eligible subtotal in rupees"
                  className="admin-input"
                  style={{ width: "7rem", padding: "0.28rem 0.5rem" }}
                  value={sampleSubtotal}
                  onChange={(e) => setSampleSubtotal(e.target.value)}
                />
              </label>
            </div>
            <div style={{ fontSize: "0.86rem", color: "#173c26" }}>
              {preview.eligible ? (
                <>
                  Discount applied: <strong>₹{preview.discountInr}</strong> · Post-discount merchandise total:{" "}
                  <strong>₹{preview.finalProductTotalInr}</strong> (inclusive GST extracted proportionally; shipping weight &amp; slab charge unchanged)
                </>
              ) : (
                <span>{preview.reason}</span>
              )}
            </div>
          </div>
        </section>

        {/* ELIGIBILITY */}
        <section className="admin-detail-section">
          <h3>3. Catalogue Eligibility</h3>
          <div className="admin-field" style={{ marginBottom: scope === "ALL" ? 0 : "0.75rem" }}>
            <label className="admin-label" htmlFor="coupon-scope">Applies to</label>
            <select
              id="coupon-scope"
              className="admin-input"
              value={scope}
              onChange={(e) => setScope(e.target.value as AdminCouponScope)}
            >
              <option value="ALL">All eligible catalogue products</option>
              <option value="SELECTED_PRODUCTS">Selected products only</option>
              <option value="SELECTED_CATEGORIES">Selected categories only</option>
            </select>
          </div>

          {scope === "SELECTED_PRODUCTS" ? (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem" }}>
                <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                  Select eligible products ({productIds.length} selected)
                </span>
                <div style={{ position: "relative", width: "14rem" }}>
                  <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "0.55rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
                  <input
                    type="search"
                    className="admin-input"
                    aria-label="Filter products"
                    style={{ paddingLeft: "1.9rem", fontSize: "0.82rem", paddingBlock: "0.32rem" }}
                    placeholder="Filter products…"
                    value={productFilter}
                    onChange={(e) => setProductFilter(e.target.value)}
                  />
                </div>
              </div>
              <div className="admin-selector-list" role="group" aria-label="Eligible products">
                {filteredProducts.map((p) => (
                  <label key={p.id} className="admin-selector-option">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                      <input
                        type="checkbox"
                        checked={productIds.includes(p.id)}
                        onChange={(e) => {
                          setProductIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                          );
                        }}
                      />
                      <span>{p.name}</span>
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>{p.publication}</span>
                  </label>
                ))}
              </div>
              {fieldErrors.productIds ? (
                <p role="alert" style={{ margin: "0.35rem 0 0", fontSize: "0.8rem", color: "var(--admin-danger)" }}>
                  {fieldErrors.productIds}
                </p>
              ) : null}
            </div>
          ) : null}

          {scope === "SELECTED_CATEGORIES" ? (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem" }}>
                <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                  Select eligible categories ({categoryIds.length} selected)
                </span>
                <div style={{ position: "relative", width: "14rem" }}>
                  <Search size={14} aria-hidden="true" style={{ position: "absolute", left: "0.55rem", top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
                  <input
                    type="search"
                    className="admin-input"
                    aria-label="Filter categories"
                    style={{ paddingLeft: "1.9rem", fontSize: "0.82rem", paddingBlock: "0.32rem" }}
                    placeholder="Filter categories…"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  />
                </div>
              </div>
              <div className="admin-selector-list" role="group" aria-label="Eligible categories">
                {filteredCategories.map((c) => (
                  <label key={c.id} className="admin-selector-option">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                      <input
                        type="checkbox"
                        checked={categoryIds.includes(c.id)}
                        onChange={(e) => {
                          setCategoryIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                          );
                        }}
                      />
                      <span>{c.name}</span>
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "var(--admin-muted)" }}>{c.slug}</span>
                  </label>
                ))}
              </div>
              {fieldErrors.categoryIds ? (
                <p role="alert" style={{ margin: "0.35rem 0 0", fontSize: "0.8rem", color: "var(--admin-danger)" }}>
                  {fieldErrors.categoryIds}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* VALIDITY & USAGE RESTRICTIONS */}
        <section className="admin-detail-section">
          <h3>4. Validity &amp; Usage Limits</h3>
          <div className="admin-form-grid-2">
            <AdminTextInput
              id="coupon-starts-at"
              type="datetime-local"
              label="Start date & time (optional)"
              value={startsAtLocal}
              onChange={(e) => setStartsAtLocal(e.target.value)}
              error={fieldErrors.startsAt}
            />

            <div>
              <AdminTextInput
                id="coupon-ends-at"
                type="datetime-local"
                label="Expiry date & time"
                disabled={noExpiry}
                value={noExpiry ? "" : endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
                error={fieldErrors.endsAt}
              />
              <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", marginTop: "0.4rem", fontSize: "0.82rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={noExpiry}
                  onChange={(e) => {
                    setNoExpiry(e.target.checked);
                    if (e.target.checked) setEndsAtLocal("");
                  }}
                />
                No expiry date
              </label>
            </div>

            <AdminNumberInput
              id="coupon-usage-limit"
              min={1}
              label="Total usage limit (optional)"
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              placeholder="Unlimited"
              hint="Includes active pending-payment reservations and completed redemptions."
              error={fieldErrors.usageLimit}
            />

            <AdminNumberInput
              id="coupon-per-customer-limit"
              min={1}
              label="Per-customer limit (optional)"
              value={perCustomerUsageLimit}
              onChange={(e) => setPerCustomerUsageLimit(e.target.value)}
              placeholder="Unlimited"
              hint="Enforced at guest checkout using normalized email or 10-digit Indian mobile without mandatory login."
              error={fieldErrors.perCustomerUsageLimit}
            />
          </div>
        </section>
      </div>
    </AdminModalDialog>
  );
}
