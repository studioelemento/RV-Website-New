"use client";

import {
  maxHomepageFeaturedProducts,
  normalizeCatalogueSlug,
  type AdminBrandDto,
  type AdminCatalogueAttributeDto,
  type AdminCategoryDto,
  type AdminProductDetailDto,
  type AdminProductEditorTab,
} from "@shared/admin-catalogue";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ExternalLink,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AdminButton,
  AdminCheckbox,
  AdminConfirmationDialog,
  AdminNumberInput,
  AdminSectionPanel,
  AdminSelect,
  AdminStatusBadge,
  AdminSwitch,
  AdminTextInput,
  useAdminToast,
} from "@/components/ui";
import {
  createInitialProductFormState,
  ProductContentTab,
  ProductInventoryTab,
  ProductMediaTab,
  ProductPricingTab,
  ProductSeoTab,
  ProductShippingTab,
  ProductVariationsTab,
  toSavePayload,
  type ProductEditorFormState,
} from "./product-editor-tabs";

type ValidationIssue = {
  tab: AdminProductEditorTab;
  field: string;
  message: string;
};

type ProductEditorViewProps = {
  initialProduct: AdminProductDetailDto | null;
  brands: AdminBrandDto[];
  categories: AdminCategoryDto[];
  reusableAttributes: AdminCatalogueAttributeDto[];
  permissions: readonly string[];
  websiteBaseUrl: string;
};

const ALL_TABS: { key: AdminProductEditorTab; label: string; variableOnly?: boolean }[] = [
  { key: "general", label: "General" },
  { key: "content", label: "Content" },
  { key: "media", label: "Media" },
  { key: "pricing", label: "Pricing" },
  { key: "inventory", label: "Inventory" },
  { key: "variations", label: "Variations", variableOnly: true },
  { key: "shipping", label: "Shipping" },
  { key: "seo", label: "SEO" },
];

export function ProductEditorView({
  initialProduct,
  brands,
  categories,
  reusableAttributes,
  permissions,
  websiteBaseUrl,
}: ProductEditorViewProps) {
  const router = useRouter();
  const { pushToast } = useAdminToast();
  const [product, setProduct] = useState<AdminProductDetailDto | null>(initialProduct);
  const [form, setForm] = useState<ProductEditorFormState>(() =>
    createInitialProductFormState(initialProduct, brands),
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(toSavePayload(createInitialProductFormState(initialProduct, brands))),
  );
  const [activeTab, setActiveTab] = useState<AdminProductEditorTab>("general");
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [slugLockedToManual, setSlugLockedToManual] = useState(Boolean(initialProduct));
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  const canPublish = permissions.includes("products.publish");
  const canUpdate = permissions.includes(product ? "products.update" : "products.create");
  const canConfigureTax = permissions.includes("tax.configure");
  const canAdjustInventory = permissions.includes("inventory.adjust");
  const canUploadMedia = permissions.includes("media.manage");
  const canConfigureSeo = permissions.includes("seo.configure") || canUpdate;

  const isDirty = useMemo(
    () => JSON.stringify(toSavePayload(form)) !== savedSnapshot,
    [form, savedSnapshot],
  );

  useEffect(() => {
    if (!isDirty) return;
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const visibleTabs = useMemo(
    () => ALL_TABS.filter((t) => !t.variableOnly || form.type === "VARIABLE"),
    [form.type],
  );

  const effectiveTab: AdminProductEditorTab =
    form.type === "SIMPLE" && activeTab === "variations" ? "pricing" : activeTab;

  const issuesByTab = useMemo(() => {
    const map = new Map<AdminProductEditorTab, ValidationIssue[]>();
    for (const issue of issues) {
      const list = map.get(issue.tab) ?? [];
      list.push(issue);
      map.set(issue.tab, list);
    }
    return map;
  }, [issues]);

  const reloadSavedProduct = useCallback(async () => {
    if (!product?.id) return;
    const res = await fetch(`/api/catalogue/products/${encodeURIComponent(product.id)}`, {
      cache: "no-store",
    });
    const body = (await res.json()) as {
      ok?: boolean;
      data?: { product?: AdminProductDetailDto };
    };
    if (res.ok && body.ok === true && body.data?.product) {
      const refreshed = createInitialProductFormState(body.data.product, brands);
      setProduct(body.data.product);
      setForm(refreshed);
      setSavedSnapshot(JSON.stringify(toSavePayload(refreshed)));
    }
  }, [product, brands]);

  async function handleSave(overridePublication?: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
    if (saving) return;
    setSaving(true);
    setIssues([]);
    setServerError(null);

    const effectiveForm: ProductEditorFormState = overridePublication
      ? {
          ...form,
          publication: overridePublication,
          visibility: overridePublication === "PUBLISHED" ? "VISIBLE" : form.visibility,
        }
      : form;

    try {
      const payload = toSavePayload(effectiveForm);
      const endpoint = product?.id
        ? `/api/catalogue/products/${encodeURIComponent(product.id)}`
        : "/api/catalogue/products";
      const method = product?.id ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        router.push("/session-expired");
        return;
      }

      const body = (await res.json()) as {
        ok?: boolean;
        data?: { product?: AdminProductDetailDto };
        error?: { code?: string; message?: string; issues?: ValidationIssue[] };
      };

      if (!res.ok || body.ok !== true || !body.data?.product) {
        const returnedIssues = body.error?.issues ?? [];
        setIssues(returnedIssues);
        setServerError(body.error?.message || "Failed to save product changes.");
        if (returnedIssues[0]?.tab) {
          setActiveTab(returnedIssues[0].tab);
        }
        pushToast({
          title: body.error?.code === "CONCURRENCY_CONFLICT" ? "Concurrent edit detected" : "Save blocked",
          description: body.error?.message || "Check highlighted validation messages.",
          tone: "danger",
        });
        return;
      }

      const saved = body.data.product;
      const nextState = createInitialProductFormState(saved, brands);
      setProduct(saved);
      setForm(nextState);
      setSavedSnapshot(JSON.stringify(toSavePayload(nextState)));
      setSlugLockedToManual(true);
      pushToast({
        title: product ? "Product changes saved" : "Draft product created",
        description: saved.name,
        tone: "success",
      });

      if (!product) {
        router.replace(`/products/${encodeURIComponent(saved.id)}/edit`);
      }
    } catch {
      setServerError("Network error saving product. Your form edits have been preserved.");
      pushToast({ title: "Network error", description: "Unsaved changes remain in the editor.", tone: "danger" });
    } finally {
      setSaving(false);
    }
  }

  async function handlePreview() {
    if (previewing) return;
    setPreviewing(true);
    const popup = window.open("about:blank", "_blank");
    try {
      const res = await fetch("/api/catalogue/products/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product?.id ?? null,
          payload: toSavePayload(form),
        }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        data?: { token?: string };
        error?: { message?: string };
      };
      if (!res.ok || body.ok !== true || !body.data?.token) {
        popup?.close();
        pushToast({ title: body.error?.message || "Preview unavailable", tone: "danger" });
        return;
      }
      const targetUrl = `${websiteBaseUrl}/shop/preview/${body.data.token}`;
      if (popup) {
        popup.opener = null;
        popup.location.href = targetUrl;
      } else {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      popup?.close();
      pushToast({ title: "Failed to build preview snapshot", tone: "danger" });
    } finally {
      setPreviewing(false);
    }
  }

  function handleBackNavigation() {
    if (isDirty) {
      setLeaveConfirmOpen(true);
    } else {
      router.push("/products");
    }
  }

  function moveSpec(idx: number, dir: -1 | 1) {
    setForm((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.specifications.length) return prev;
      const next = [...prev.specifications];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, specifications: next };
    });
  }

  return (
    <div>
      {/* Sticky Editor Header */}
      <div className="admin-editor-header-sticky">
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.65rem", minWidth: 0 }}>
            <AdminButton variant="ghost" size="sm" onClick={handleBackNavigation}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Products</span>
            </AdminButton>
            <h1
              style={{
                margin: 0,
                fontSize: "1.25rem",
                fontWeight: 700,
                color: "var(--admin-navy)",
                letterSpacing: "-0.02em",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                maxWidth: "24rem",
              }}
            >
              {form.name.trim() || (product ? product.name : "New Product")}
            </h1>
            <AdminStatusBadge
              tone={
                form.publication === "PUBLISHED" ? "success" : form.publication === "ARCHIVED" ? "neutral" : "warning"
              }
            >
              {form.publication}
            </AdminStatusBadge>
            <AdminStatusBadge tone={form.purchaseEnabled ? "success" : "neutral"}>
              {form.purchaseEnabled ? "Purchasing enabled" : "Showcase only"}
            </AdminStatusBadge>
            {isDirty ? <AdminStatusBadge tone="warning">Unsaved changes</AdminStatusBadge> : null}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <AdminButton variant="secondary" size="sm" disabled={previewing} onClick={() => void handlePreview()}>
              <ExternalLink size={14} aria-hidden="true" />
              <span>{previewing ? "Preparing preview..." : "Preview"}</span>
            </AdminButton>
            {canUpdate ? (
              <>
                {form.publication === "DRAFT" && canPublish ? (
                  <AdminButton
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSave("PUBLISHED")}
                  >
                    Publish
                  </AdminButton>
                ) : null}
                <AdminButton variant="primary" size="sm" disabled={saving} onClick={() => void handleSave()}>
                  <Save size={14} aria-hidden="true" />
                  <span>{saving ? "Saving..." : product ? "Save changes" : "Save draft"}</span>
                </AdminButton>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {serverError ? (
        <div role="alert" className="admin-alert admin-alert-error" style={{ marginBottom: "1rem" }}>
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: "0.1rem" }} aria-hidden="true" />
          <div style={{ display: "grid", gap: "0.35rem" }}>
            <strong>{serverError}</strong>
            {issues.length > 0 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {issues.map((issue, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="admin-btn admin-btn-ghost admin-btn-sm"
                    style={{ padding: "0.15rem 0.45rem", fontSize: "0.78rem", color: "#991b1b" }}
                    onClick={() => setActiveTab(issue.tab)}
                  >
                    [{issue.tab}] {issue.message}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Approved 8-Tab Navigation Bar */}
      <div className="admin-tabs-bar" role="tablist" aria-label="Product editor sections">
        {visibleTabs.map((tab) => {
          const tabErrors = issuesByTab.get(tab.key);
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={effectiveTab === tab.key}
              className="admin-tab-btn"
              onClick={() => setActiveTab(tab.key)}
            >
              <span>{tab.label}</span>
              {tabErrors && tabErrors.length > 0 ? (
                <span className="admin-tab-error-dot" aria-label={`${tabErrors.length} error(s)`} />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {effectiveTab === "general" ? (
        <div style={{ display: "grid", gap: "1.15rem" }}>
          <AdminSectionPanel title="Core Identity & Lifecycle">
            <div style={{ display: "grid", gap: "1rem" }}>
              <div className="admin-form-grid-2">
                <AdminTextInput
                  id="product-name"
                  label="Product name"
                  required
                  value={form.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((p) => ({
                      ...p,
                      name: nextName,
                      slug: slugLockedToManual ? p.slug : normalizeCatalogueSlug(nextName),
                    }));
                  }}
                />
                <AdminTextInput
                  id="product-slug"
                  label="URL slug"
                  required
                  hint={
                    form.publication === "PUBLISHED"
                      ? "Changing a published slug records an automatic permanent redirect in ProductSlugHistory."
                      : "Lowercase URL segment under /shop/<slug>."
                  }
                  value={form.slug}
                  onChange={(e) => {
                    setSlugLockedToManual(true);
                    setForm((p) => ({ ...p, slug: e.target.value }));
                  }}
                />
              </div>

              <div className="admin-form-grid-3">
                <AdminSelect
                  id="product-brand"
                  label="Brand"
                  required
                  value={form.brandId}
                  onChange={(e) => setForm((p) => ({ ...p, brandId: e.target.value }))}
                  options={brands.map((b) => ({
                    value: b.id,
                    label: b.isActive ? b.name : `${b.name} (Archived)`,
                  }))}
                />

                <AdminSelect
                  id="product-type"
                  label="Product type"
                  disabled={Boolean(product?.hasOrdersOrCarts || (product && product.variants.length > 1))}
                  hint={
                    product?.hasOrdersOrCarts
                      ? "Type locked by existing variants/orders/reservations."
                      : "Simple has 1 SKU; Variable uses attribute combinations."
                  }
                  value={form.type}
                  onChange={(e) => {
                    const nextType = e.target.value as "SIMPLE" | "VARIABLE";
                    setForm((p) => ({
                      ...p,
                      type: nextType,
                      variants:
                        nextType === "SIMPLE"
                          ? [p.variants[0] ?? createInitialProductFormState(null, brands).variants[0]]
                          : p.variants,
                    }));
                  }}
                  options={[
                    { value: "SIMPLE", label: "Simple product (single SKU)" },
                    { value: "VARIABLE", label: "Variable product (multiple variations)" },
                  ]}
                />

                <AdminTextInput
                  id="product-package-info"
                  label="Package summary line"
                  placeholder="e.g. Pack of 10 cans (10 g each)"
                  value={form.packageInformation}
                  onChange={(e) => setForm((p) => ({ ...p, packageInformation: e.target.value }))}
                />
              </div>

              <div className="admin-form-grid-3">
                <AdminSelect
                  id="product-publication"
                  label="Publication status"
                  disabled={!canPublish}
                  value={form.publication}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      publication: e.target.value as "DRAFT" | "PUBLISHED" | "ARCHIVED",
                    }))
                  }
                  options={[
                    { value: "DRAFT", label: "Draft (internal only)" },
                    { value: "PUBLISHED", label: "Published" },
                    { value: "ARCHIVED", label: "Archived (hidden & non-purchasable)" },
                  ]}
                />
                <AdminSelect
                  id="product-visibility"
                  label="Storefront visibility"
                  disabled={!canPublish}
                  value={form.visibility}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      visibility: e.target.value as "VISIBLE" | "HIDDEN",
                    }))
                  }
                  options={[
                    { value: "VISIBLE", label: "Visible in listings & search" },
                    { value: "HIDDEN", label: "Hidden from public discovery" },
                  ]}
                />
                <AdminNumberInput
                  id="product-featured-order"
                  label="Featured display priority (0 = highest)"
                  min="0"
                  disabled={!canPublish || !form.isFeatured}
                  hint={`Homepage displays up to ${maxHomepageFeaturedProducts} featured products ordered cleanly by priority.`}
                  value={form.featuredOrder}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      featuredOrder: Math.max(0, Number(e.target.value || 0)),
                    }))
                  }
                />
              </div>

              <AdminSwitch
                id="product-is-featured"
                label="Feature this product on homepage showcase"
                description={`Up to ${maxHomepageFeaturedProducts} eligible published/visible products appear on the homepage sorted by Featured Priority.`}
                disabled={!canPublish}
                checked={form.isFeatured}
                onChange={(checked) => setForm((p) => ({ ...p, isFeatured: checked }))}
              />
            </div>
          </AdminSectionPanel>

          <AdminSectionPanel title="Categories" description="Assign applicable product categories.">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.9rem" }}>
              {categories.map((cat) => (
                <AdminCheckbox
                  key={cat.id}
                  id={`prod-cat-${cat.id}`}
                  label={cat.parentName ? `${cat.parentName} › ${cat.name}` : cat.name}
                  checked={form.categoryIds.includes(cat.id)}
                  onChange={(checked) =>
                    setForm((p) => ({
                      ...p,
                      categoryIds: checked
                        ? Array.from(new Set([...p.categoryIds, cat.id]))
                        : p.categoryIds.filter((id) => id !== cat.id),
                    }))
                  }
                />
              ))}
            </div>
          </AdminSectionPanel>

          <AdminSectionPanel
            title="Product Specifications"
            description="Structured key-value rows shown on the Additional Information tab."
            actions={
              <AdminButton
                size="sm"
                variant="secondary"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    specifications: [...p.specifications, { label: "", value: "" }],
                  }))
                }
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add specification</span>
              </AdminButton>
            }
          >
            {form.specifications.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>
                No custom specification rows added.
              </p>
            ) : (
              <div style={{ display: "grid", gap: "0.55rem" }}>
                {form.specifications.map((spec, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr) auto",
                      gap: "0.5rem",
                      alignItems: "center",
                    }}
                  >
                    <input
                      type="text"
                      aria-label={`Specification label ${idx + 1}`}
                      placeholder="Label (e.g. Net Weight)"
                      value={spec.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((p) => {
                          const next = [...p.specifications];
                          next[idx] = { ...next[idx], label: val };
                          return { ...p, specifications: next };
                        });
                      }}
                      className="admin-input"
                    />
                    <input
                      type="text"
                      aria-label={`Specification value ${idx + 1}`}
                      placeholder="Value (e.g. 200 g)"
                      value={spec.value}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((p) => {
                          const next = [...p.specifications];
                          next[idx] = { ...next[idx], value: val };
                          return { ...p, specifications: next };
                        });
                      }}
                      className="admin-input"
                    />
                    <div style={{ display: "inline-flex", gap: "0.2rem" }}>
                      <AdminButton size="sm" variant="ghost" disabled={idx === 0} onClick={() => moveSpec(idx, -1)} aria-label="Move spec up">
                        <ArrowUp size={14} aria-hidden="true" />
                      </AdminButton>
                      <AdminButton size="sm" variant="ghost" disabled={idx === form.specifications.length - 1} onClick={() => moveSpec(idx, 1)} aria-label="Move spec down">
                        <ArrowDown size={14} aria-hidden="true" />
                      </AdminButton>
                      <AdminButton
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove specification ${idx + 1}`}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            specifications: p.specifications.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </AdminButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminSectionPanel>
        </div>
      ) : null}

      {effectiveTab === "content" ? (
        <ProductContentTab form={form} setForm={setForm} canUploadMedia={canUploadMedia} />
      ) : null}

      {effectiveTab === "media" ? (
        <ProductMediaTab form={form} setForm={setForm} canUploadMedia={canUploadMedia} />
      ) : null}

      {effectiveTab === "pricing" ? (
        <ProductPricingTab
          form={form}
          setForm={setForm}
          canConfigureTax={canConfigureTax}
          readiness={product?.purchaseReadiness ?? null}
          onOpenVariations={() => setActiveTab("variations")}
        />
      ) : null}

      {effectiveTab === "inventory" ? (
        <ProductInventoryTab
          form={form}
          setForm={setForm}
          canAdjustInventory={canAdjustInventory}
          isNewProduct={!product}
          onStockAdjusted={reloadSavedProduct}
        />
      ) : null}

      {effectiveTab === "variations" && form.type === "VARIABLE" ? (
        <ProductVariationsTab
          form={form}
          setForm={setForm}
          reusableAttributes={reusableAttributes}
        />
      ) : null}

      {effectiveTab === "shipping" ? <ProductShippingTab form={form} setForm={setForm} /> : null}

      {effectiveTab === "seo" ? (
        <ProductSeoTab
          form={form}
          setForm={setForm}
          slugHistory={product?.slugHistory ?? []}
          canConfigureSeo={canConfigureSeo}
        />
      ) : null}

      <AdminConfirmationDialog
        open={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        onConfirm={() => router.push("/products")}
        title="Discard unsaved changes?"
        message="You have unsaved edits in this product editor. Leaving now will discard them."
        confirmLabel="Discard & leave"
        confirmTone="destructive"
      />
    </div>
  );
}
