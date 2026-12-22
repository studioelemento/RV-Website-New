"use client";

import {
  adminInventoryReasons,
  computeInclusiveGstBreakdown,
  maxProductGalleryImages,
  maxVariableCombinations,
  normalizeCatalogueSlug,
  productSeoGuidance,
  type AdminBrandDto,
  type AdminCatalogueAttributeDto,
  type AdminInventoryAdjustmentMode,
  type AdminInventoryReasonCode,
  type AdminMediaAssetDto,
  type AdminProductDetailDto,
  type AdminProductSavePayload,
  type AdminProductVariantDto,
} from "@shared/admin-catalogue";
import { sanitizeRichTextHtml } from "@shared/rich-text";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ImagePlus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import {
  AdminButton,
  AdminCheckbox,
  AdminModalDialog,
  AdminNumberInput,
  AdminSectionPanel,
  AdminSelect,
  AdminSidePanel,
  AdminStatusBadge,
  AdminSwitch,
  AdminTextInput,
  AdminTextarea,
  useAdminToast,
} from "@/components/ui";
import { resolveAdminAssetPreviewUrl } from "@/lib/catalogue-media-url";
import { MediaPickerModal } from "./media-picker-modal";
import { RichTextEditor } from "./rich-text-editor";

export type ProductEditorFormState = {
  expectedUpdatedAt: string | null;
  name: string;
  slug: string;
  type: "SIMPLE" | "VARIABLE";
  brandId: string;
  categoryIds: string[];
  publication: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  visibility: "VISIBLE" | "HIDDEN";
  isFeatured: boolean;
  featuredOrder: number;
  purchaseEnabled: boolean;
  packageInformation: string;
  hsnCode: string;
  gstRate: string;
  shortDescription: string;
  shortDescriptionItems: { content: string }[];
  description: string;
  ingredients: string;
  usageInstructions: string;
  storageInstructions: string;
  specifications: { label: string; value: string }[];
  supportingContent: {
    enabled: boolean;
    imageSource: "WEBSITE_PUBLIC" | "LEGACY_HTTPS" | "BACKEND_MEDIA" | null;
    imageKey: string | null;
    imageAlt: string;
    heading: string;
    description: string;
  };
  images: {
    source: "WEBSITE_PUBLIC" | "LEGACY_HTTPS" | "BACKEND_MEDIA";
    storageKey: string;
    alt: string;
  }[];
  attributes: {
    name: string;
    key: string;
    values: { label: string; key: string }[];
  }[];
  variants: (AdminProductVariantDto & {
    id?: string;
    stockQuantity: number | null;
    reservedQuantity: number;
    availableQuantity: number | null;
    hasHistoricalReferences: boolean;
  })[];
  seo: {
    title: string;
    description: string;
    focusKeyword: string;
    canonicalUrl: string;
    openGraphTitle: string;
    openGraphDescription: string;
    openGraphImageKey: string | null;
    indexable: boolean;
  };
};

export function createInitialProductFormState(
  product: AdminProductDetailDto | null,
  brands: AdminBrandDto[],
): ProductEditorFormState {
  if (!product) {
    return {
      expectedUpdatedAt: null,
      name: "",
      slug: "",
      type: "SIMPLE",
      brandId: brands.find((b) => b.isActive)?.id ?? brands[0]?.id ?? "",
      categoryIds: [],
      publication: "DRAFT",
      visibility: "HIDDEN",
      isFeatured: false,
      featuredOrder: 0,
      purchaseEnabled: false,
      packageInformation: "",
      hsnCode: "",
      gstRate: "",
      shortDescription: "",
      shortDescriptionItems: [],
      description: "",
      ingredients: "",
      usageInstructions: "",
      storageInstructions: "",
      specifications: [],
      supportingContent: {
        enabled: false,
        imageSource: null,
        imageKey: null,
        imageAlt: "",
        heading: "",
        description: "",
      },
      images: [],
      attributes: [],
      variants: [
        {
          sku: "",
          isActive: true,
          combinationKey: "simple",
          selections: [],
          regularPrice: "",
          salePrice: "",
          saleStartsAt: "",
          saleEndsAt: "",
          manageStock: false,
          allowBackorders: false,
          stockQuantity: null,
          reservedQuantity: 0,
          availableQuantity: null,
          lowStockThreshold: null,
          maxOrderQuantity: null,
          weightGrams: "",
          lengthMm: "",
          widthMm: "",
          heightMm: "",
          imageId: null,
          imageStorageKey: null,
          hasHistoricalReferences: false,
        },
      ],
      seo: {
        title: "",
        description: "",
        focusKeyword: "",
        canonicalUrl: "",
        openGraphTitle: "",
        openGraphDescription: "",
        openGraphImageKey: null,
        indexable: false,
      },
    };
  }

  return {
    expectedUpdatedAt: product.updatedAt,
    name: product.name,
    slug: product.slug,
    type: product.type,
    brandId: product.brandId,
    categoryIds: [...product.categoryIds],
    publication: product.publication,
    visibility: product.visibility,
    isFeatured: product.isFeatured,
    featuredOrder: product.featuredOrder,
    purchaseEnabled: product.purchaseEnabled,
    packageInformation: product.packageInformation,
    hsnCode: product.hsnCode,
    gstRate: product.gstRate,
    shortDescription: product.shortDescription,
    shortDescriptionItems: product.shortDescriptionItems.map((i) => ({ content: i.content })),
    description: product.description,
    ingredients: product.ingredients,
    usageInstructions: product.usageInstructions,
    storageInstructions: product.storageInstructions,
    specifications: product.specifications.map((s) => ({ label: s.label, value: s.value })),
    supportingContent: {
      enabled: product.supportingContent.enabled,
      imageSource: product.supportingContent.imageSource,
      imageKey: product.supportingContent.imageKey,
      imageAlt: product.supportingContent.imageAlt,
      heading: product.supportingContent.heading,
      description: product.supportingContent.description,
    },
    images: product.images.map((i) => ({ source: i.source, storageKey: i.storageKey, alt: i.alt })),
    attributes: product.attributes.map((a) => ({
      name: a.name,
      key: a.key,
      values: a.values.map((v) => ({ label: v.label, key: v.key })),
    })),
    variants: product.variants.map((v) => ({ ...v })),
    seo: {
      title: product.seo.title,
      description: product.seo.description,
      focusKeyword: product.seo.focusKeyword,
      canonicalUrl: product.seo.canonicalUrl,
      openGraphTitle: product.seo.openGraphTitle,
      openGraphDescription: product.seo.openGraphDescription,
      openGraphImageKey: product.seo.openGraphImageKey,
      indexable: product.seo.indexable,
    },
  };
}

export function toSavePayload(form: ProductEditorFormState): AdminProductSavePayload {
  return {
    expectedUpdatedAt: form.expectedUpdatedAt,
    name: form.name,
    slug: form.slug,
    type: form.type,
    brandId: form.brandId,
    categoryIds: form.categoryIds,
    publication: form.publication,
    visibility: form.visibility,
    isFeatured: form.isFeatured,
    featuredOrder: form.featuredOrder,
    purchaseEnabled: form.purchaseEnabled,
    packageInformation: form.packageInformation,
    hsnCode: form.hsnCode,
    gstRate: form.gstRate,
    shortDescription: form.shortDescription,
    shortDescriptionItems: form.shortDescriptionItems,
    description: form.description,
    ingredients: form.ingredients,
    usageInstructions: form.usageInstructions,
    storageInstructions: form.storageInstructions,
    specifications: form.specifications,
    supportingContent: { ...form.supportingContent },
    images: form.images,
    attributes: form.attributes,
    variants: form.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      isActive: v.isActive,
      selections: v.selections.map((s) => ({ attributeKey: s.attributeKey, valueKey: s.valueKey })),
      regularPrice: v.regularPrice,
      salePrice: v.salePrice,
      saleStartsAt: v.saleStartsAt,
      saleEndsAt: v.saleEndsAt,
      manageStock: v.manageStock,
      allowBackorders: v.allowBackorders,
      lowStockThreshold: v.lowStockThreshold,
      maxOrderQuantity: v.maxOrderQuantity,
      weightGrams: v.weightGrams,
      lengthMm: v.lengthMm,
      widthMm: v.widthMm,
      heightMm: v.heightMm,
      imageStorageKey: v.imageStorageKey,
    })),
    seo: { ...form.seo },
  };
}

type TabProps = {
  form: ProductEditorFormState;
  setForm: (updater: (prev: ProductEditorFormState) => ProductEditorFormState) => void;
  canUploadMedia: boolean;
};

/* ---------- TAB 2: CONTENT (THREE INDEPENDENT EDITORS) ---------- */
export function ProductContentTab({ form, setForm, canUploadMedia }: TabProps) {
  const [supportPickerOpen, setSupportPickerOpen] = useState(false);

  function moveBullet(idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    setForm((prev) => {
      if (nextIdx < 0 || nextIdx >= prev.shortDescriptionItems.length) return prev;
      const items = [...prev.shortDescriptionItems];
      const [moved] = items.splice(idx, 1);
      items.splice(nextIdx, 0, moved);
      return { ...prev, shortDescriptionItems: items };
    });
  }

  const scPreviewUrl = form.supportingContent.imageKey
    ? resolveAdminAssetPreviewUrl(
        form.supportingContent.imageSource === "BACKEND_MEDIA"
          ? `/media/catalogue/${form.supportingContent.imageKey}`
          : form.supportingContent.imageKey,
      )
    : null;
  const scSanitizedHtml = sanitizeRichTextHtml(form.supportingContent.description);

  return (
    <div style={{ display: "grid", gap: "1.15rem" }}>
      {/* A. Structured Short Description */}
      <AdminSectionPanel
        title="A. Short Description (Structured Bullet Points)"
        description="Displayed as green check-circle highlights above purchasing controls on the public product page. Kept separate from Long Description."
        actions={
          <AdminButton
            size="sm"
            variant="secondary"
            disabled={form.shortDescriptionItems.length >= 20}
            onClick={() =>
              setForm((prev) => ({
                ...prev,
                shortDescriptionItems: [...prev.shortDescriptionItems, { content: "" }],
              }))
            }
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add bullet</span>
          </AdminButton>
        }
      >
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <AdminTextInput
            id="product-short-desc-summary"
            label="Intro summary / SEO fallback line (optional)"
            value={form.shortDescription}
            onChange={(e) => setForm((p) => ({ ...p, shortDescription: e.target.value }))}
            hint="Used as compact metadata/listing summary while the bullets below appear on the product page."
          />

          {form.shortDescriptionItems.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>
              No structured highlights added yet. Click &ldquo;Add bullet&rdquo; to create ordered feature highlights.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "0.55rem" }}>
              {form.shortDescriptionItems.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    padding: "0.5rem 0.65rem",
                    border: "1px solid var(--admin-border)",
                    borderRadius: "8px",
                    background: "var(--admin-bg)",
                  }}
                >
                  <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--admin-muted)", width: "1.4rem" }}>
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    aria-label={`Highlight bullet ${idx + 1}`}
                    value={item.content}
                    placeholder="Enter concise product highlight..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => {
                        const next = [...prev.shortDescriptionItems];
                        next[idx] = { content: val };
                        return { ...prev, shortDescriptionItems: next };
                      });
                    }}
                    className="admin-input"
                    style={{ flex: 1, minHeight: "2.2rem", fontSize: "0.88rem" }}
                  />
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    aria-label={`Move bullet ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => moveBullet(idx, -1)}
                  >
                    <ArrowUp size={14} aria-hidden="true" />
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    aria-label={`Move bullet ${idx + 1} down`}
                    disabled={idx === form.shortDescriptionItems.length - 1}
                    onClick={() => moveBullet(idx, 1)}
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove bullet ${idx + 1}`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        shortDescriptionItems: prev.shortDescriptionItems.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </AdminButton>
                </div>
              ))}
            </div>
          )}

          {form.shortDescriptionItems.some((b) => b.content.trim()) ? (
            <div
              style={{
                padding: "0.75rem 0.95rem",
                borderRadius: "8px",
                background: "#f8fafc",
                border: "1px solid var(--admin-border)",
              }}
            >
              <p style={{ margin: "0 0 0.45rem", fontSize: "0.76rem", fontWeight: 700, color: "var(--admin-muted)" }}>
                LIVE SHORT DESCRIPTION PREVIEW
              </p>
              <ul style={{ margin: 0, paddingLeft: 0, listStyle: "none", display: "grid", gap: "0.35rem" }}>
                {form.shortDescriptionItems
                  .filter((b) => b.content.trim())
                  .map((b, i) => (
                    <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: "0.45rem", fontSize: "0.86rem" }}>
                      <CheckCircle2 size={15} style={{ color: "#2C6B43", marginTop: "0.18rem", flexShrink: 0 }} aria-hidden="true" />
                      <span>{b.content}</span>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </div>
      </AdminSectionPanel>

      {/* B. Long Description */}
      <AdminSectionPanel
        title="B. Long Description (Primary Rich-Text Editorial)"
        description="Main detailed product overview rendered in the primary Description tab. Sanitised with @shared/rich-text allowlist."
      >
        <div style={{ display: "grid", gap: "1rem" }}>
          <RichTextEditor
            id="product-long-description"
            label="Primary long description"
            value={form.description}
            onChange={(html) => setForm((p) => ({ ...p, description: html }))}
            hint="Allowed tags: paragraphs, H2–H4 headings, bold, italic, underline, lists, links, tables, and safe images."
            canUploadMedia={canUploadMedia}
          />

          <div className="admin-form-grid-3">
            <AdminTextarea
              id="product-ingredients"
              label="Ingredients / Composition (Additional Info tab)"
              rows={3}
              value={form.ingredients}
              onChange={(e) => setForm((p) => ({ ...p, ingredients: e.target.value }))}
            />
            <AdminTextarea
              id="product-usage"
              label="Usage Instructions (Additional Info tab)"
              rows={3}
              value={form.usageInstructions}
              onChange={(e) => setForm((p) => ({ ...p, usageInstructions: e.target.value }))}
            />
            <AdminTextarea
              id="product-storage"
              label="Storage Instructions (Additional Info tab)"
              rows={3}
              value={form.storageInstructions}
              onChange={(e) => setForm((p) => ({ ...p, storageInstructions: e.target.value }))}
            />
          </div>
        </div>
      </AdminSectionPanel>

      {/* C. Optional Supporting Content */}
      <AdminSectionPanel
        title="C. Optional Supporting Content (Adaptive Right Column)"
        description="Displayed alongside Long Description on desktop when enabled, and adapts automatically to single-column when disabled or absent."
        actions={
          <AdminSwitch
            id="supporting-content-enabled"
            label={form.supportingContent.enabled ? "Enabled" : "Disabled"}
            checked={form.supportingContent.enabled}
            onChange={(checked) =>
              setForm((p) => ({
                ...p,
                supportingContent: { ...p.supportingContent, enabled: checked },
              }))
            }
          />
        }
      >
        {!form.supportingContent.enabled ? (
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--admin-muted)" }}>
            Supporting content is currently disabled. The public Description tab renders in clean single-column mode.
          </p>
        ) : (
          <div style={{ display: "grid", gap: "1rem" }}>
            <div className="admin-form-grid-2">
              <AdminTextInput
                id="supporting-heading"
                label="Supporting heading (optional)"
                placeholder="e.g. How to Prepare & Consume"
                value={form.supportingContent.heading}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    supportingContent: { ...p.supportingContent, heading: e.target.value },
                  }))
                }
              />
              <AdminTextInput
                id="supporting-image-alt"
                label="Supporting image alt text"
                placeholder="Accessible description of supporting visual"
                value={form.supportingContent.imageAlt}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    supportingContent: { ...p.supportingContent, imageAlt: e.target.value },
                  }))
                }
              />
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem" }}>
              {scPreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={scPreviewUrl}
                  alt={form.supportingContent.imageAlt || "Supporting content image"}
                  style={{ width: "80px", height: "64px", objectFit: "cover", borderRadius: "8px", border: "1px solid var(--admin-border)" }}
                />
              ) : null}
              <AdminButton variant="secondary" size="sm" onClick={() => setSupportPickerOpen(true)}>
                <ImagePlus size={14} aria-hidden="true" />
                <span>{scPreviewUrl ? "Replace supporting image" : "Select / upload supporting image (optional)"}</span>
              </AdminButton>
              {form.supportingContent.imageKey ? (
                <AdminButton
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      supportingContent: { ...p.supportingContent, imageKey: null, imageSource: null, imageAlt: "" },
                    }))
                  }
                >
                  Remove image (keep text-only)
                </AdminButton>
              ) : null}
            </div>

            <RichTextEditor
              id="product-supporting-description"
              label="Supporting content description"
              value={form.supportingContent.description}
              onChange={(html) =>
                setForm((p) => ({
                  ...p,
                  supportingContent: { ...p.supportingContent, description: html },
                }))
              }
              canUploadMedia={canUploadMedia}
            />

            {(form.supportingContent.heading.trim() || scSanitizedHtml || scPreviewUrl) ? (
              <div style={{ padding: "0.85rem", borderRadius: "8px", background: "#f4f5f2", border: "1px solid var(--admin-border)" }}>
                <p style={{ margin: "0 0 0.45rem", fontSize: "0.75rem", fontWeight: 700, color: "var(--admin-muted)" }}>
                  SUPPORTING COLUMN PREVIEW
                </p>
                {scPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={scPreviewUrl}
                    alt={form.supportingContent.imageAlt || "Supporting visual"}
                    style={{ maxWidth: "240px", maxHeight: "150px", borderRadius: "8px", marginBottom: "0.5rem", display: "block" }}
                  />
                ) : null}
                {form.supportingContent.heading.trim() ? (
                  <h4 style={{ margin: "0 0 0.35rem", color: "var(--admin-navy)" }}>{form.supportingContent.heading}</h4>
                ) : null}
                {scSanitizedHtml ? (
                  <div className="admin-rte-surface" style={{ minHeight: "auto", padding: 0 }} dangerouslySetInnerHTML={{ __html: scSanitizedHtml }} />
                ) : null}
              </div>
            ) : null}

            <MediaPickerModal
              open={supportPickerOpen}
              onClose={() => setSupportPickerOpen(false)}
              title="Select supporting content image"
              canUpload={canUploadMedia}
              onSelect={(asset) =>
                setForm((p) => ({
                  ...p,
                  supportingContent: {
                    ...p.supportingContent,
                    imageSource: asset.source,
                    imageKey: asset.storageKey,
                    imageAlt: p.supportingContent.imageAlt || asset.alt,
                  },
                }))
              }
            />
          </div>
        )}
      </AdminSectionPanel>
    </div>
  );
}

/* ---------- TAB 3: MEDIA ---------- */
export function ProductMediaTab({ form, setForm, canUploadMedia }: TabProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  function addMediaAsset(asset: AdminMediaAssetDto) {
    setForm((prev) => {
      if (prev.images.some((i) => i.storageKey === asset.storageKey)) {
        return prev;
      }
      if (prev.images.length >= maxProductGalleryImages) {
        return prev;
      }
      return {
        ...prev,
        images: [...prev.images, { source: asset.source, storageKey: asset.storageKey, alt: asset.alt }],
      };
    });
  }

  function moveImage(idx: number, nextIdx: number) {
    setForm((prev) => {
      if (nextIdx < 0 || nextIdx >= prev.images.length) return prev;
      const imgs = [...prev.images];
      const [moved] = imgs.splice(idx, 1);
      imgs.splice(nextIdx, 0, moved);
      return { ...prev, images: imgs };
    });
  }

  return (
    <AdminSectionPanel
      title="Product Gallery Media"
      description="Position 1 serves as the primary product photograph across cards, search, and Open Graph metadata."
      actions={
        <AdminButton
          variant="primary"
          size="sm"
          disabled={form.images.length >= maxProductGalleryImages}
          onClick={() => setPickerOpen(true)}
        >
          <ImagePlus size={15} aria-hidden="true" />
          <span>Add / upload image</span>
        </AdminButton>
      }
    >
      {form.images.length === 0 ? (
        <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--admin-muted)" }}>
          No product images linked yet. Upload or choose verified packaging photographs.
        </p>
      ) : (
        <div className="admin-media-grid">
          {form.images.map((img, idx) => {
            const previewUrl = resolveAdminAssetPreviewUrl(
              img.source === "BACKEND_MEDIA" ? `/media/catalogue/${img.storageKey}` : img.storageKey,
            );
            return (
              <div key={img.storageKey} className="admin-media-card">
                <div
                  style={{
                    height: "130px",
                    background: "var(--admin-bg)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderBottom: "1px solid var(--admin-border)",
                    position: "relative",
                  }}
                >
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewUrl} alt={img.alt} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
                  ) : null}
                  {idx === 0 ? (
                    <span style={{ position: "absolute", top: "0.4rem", left: "0.4rem" }}>
                      <AdminStatusBadge tone="success">Primary</AdminStatusBadge>
                    </span>
                  ) : null}
                </div>
                <div style={{ padding: "0.6rem", display: "grid", gap: "0.45rem", flex: 1 }}>
                  <input
                    type="text"
                    aria-label={`Alt text for gallery image ${idx + 1}`}
                    value={img.alt}
                    placeholder="Image alt text"
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => {
                        const imgs = [...prev.images];
                        imgs[idx] = { ...imgs[idx], alt: val };
                        return { ...prev, images: imgs };
                      });
                    }}
                    className="admin-input"
                    style={{ minHeight: "2rem", padding: "0.3rem 0.5rem", fontSize: "0.78rem" }}
                  />
                  <div style={{ display: "flex", gap: "0.25rem", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", gap: "0.2rem" }}>
                      {idx > 0 ? (
                        <AdminButton size="sm" variant="ghost" title="Set as main image" aria-label={`Set image ${idx + 1} as main`} onClick={() => moveImage(idx, 0)}>
                          <Star size={14} aria-hidden="true" />
                        </AdminButton>
                      ) : null}
                      <AdminButton size="sm" variant="ghost" disabled={idx === 0} aria-label="Move image left" onClick={() => moveImage(idx, idx - 1)}>
                        <ArrowUp size={14} aria-hidden="true" />
                      </AdminButton>
                      <AdminButton size="sm" variant="ghost" disabled={idx === form.images.length - 1} aria-label="Move image right" onClick={() => moveImage(idx, idx + 1)}>
                        <ArrowDown size={14} aria-hidden="true" />
                      </AdminButton>
                    </div>
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove image ${idx + 1} from gallery`}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          images: prev.images.filter((_, i) => i !== idx),
                          variants: prev.variants.map((v) =>
                            v.imageStorageKey === img.storageKey ? { ...v, imageStorageKey: null } : v,
                          ),
                          seo:
                            prev.seo.openGraphImageKey === img.storageKey
                              ? { ...prev.seo, openGraphImageKey: null }
                              : prev.seo,
                        }))
                      }
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </AdminButton>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Add product gallery image"
        canUpload={canUploadMedia}
        onSelect={addMediaAsset}
      />
    </AdminSectionPanel>
  );
}

/* ---------- TAB 4: PRICING & TAXATION ---------- */
export function ProductPricingTab({
  form,
  setForm,
  canConfigureTax,
  readiness,
  onOpenVariations,
}: {
  form: ProductEditorFormState;
  setForm: (updater: (prev: ProductEditorFormState) => ProductEditorFormState) => void;
  canConfigureTax: boolean;
  readiness: AdminProductDetailDto["purchaseReadiness"] | null;
  onOpenVariations: () => void;
}) {
  const firstVar = form.variants[0];
  const gstPct = Number(form.gstRate);
  const priceNum = Number(firstVar?.salePrice || firstVar?.regularPrice || 0);
  const breakdown =
    Number.isFinite(gstPct) && form.gstRate.trim() !== "" && priceNum > 0
      ? computeInclusiveGstBreakdown(priceNum, gstPct)
      : null;

  return (
    <div style={{ display: "grid", gap: "1.15rem" }}>
      <AdminSectionPanel
        title="Taxation & HSN Classification (GST-Inclusive Display)"
        description="Displayed INR prices include GST. Never fabricate unverified HSN or GST rates for showcase items."
      >
        <div className="admin-form-grid-2">
          <AdminTextInput
            id="product-hsn"
            label="HSN code (4, 6, or 8 digits)"
            placeholder="e.g. 21069099"
            disabled={!canConfigureTax}
            value={form.hsnCode}
            onChange={(e) => setForm((p) => ({ ...p, hsnCode: e.target.value }))}
          />
          <AdminNumberInput
            id="product-gst-rate"
            label="GST rate (%)"
            step="0.01"
            min="0"
            max="100"
            placeholder="e.g. 5 or 12 or 18"
            disabled={!canConfigureTax}
            value={form.gstRate}
            onChange={(e) => setForm((p) => ({ ...p, gstRate: e.target.value }))}
          />
        </div>

        {breakdown ? (
          <div
            style={{
              marginTop: "0.9rem",
              padding: "0.75rem 0.9rem",
              borderRadius: "8px",
              background: "var(--admin-bg)",
              border: "1px solid var(--admin-border)",
              fontSize: "0.84rem",
            }}
          >
            GST breakdown preview on ₹{breakdown.grossInr.toFixed(2)}: Taxable ₹{breakdown.taxableInr.toFixed(2)} + GST ₹{breakdown.gstAmountInr.toFixed(2)}
          </div>
        ) : null}
      </AdminSectionPanel>

      {form.type === "SIMPLE" && firstVar ? (
        <AdminSectionPanel title="Simple Product SKU & INR Pricing">
          <div className="admin-form-grid-3">
            <AdminTextInput
              id="simple-sku"
              label="Canonical SKU code"
              required
              disabled={firstVar.hasHistoricalReferences}
              hint={firstVar.hasHistoricalReferences ? "SKU locked because orders, carts, or movements exist." : undefined}
              value={firstVar.sku}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  variants: [{ ...p.variants[0], sku: e.target.value }],
                }))
              }
            />
            <AdminNumberInput
              id="simple-regular-price"
              label="Regular Price (INR, GST incl.)"
              step="0.01"
              min="0"
              value={firstVar.regularPrice}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  variants: [{ ...p.variants[0], regularPrice: e.target.value }],
                }))
              }
            />
            <AdminNumberInput
              id="simple-sale-price"
              label="Sale Price (INR, optional)"
              step="0.01"
              min="0"
              value={firstVar.salePrice}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  variants: [{ ...p.variants[0], salePrice: e.target.value }],
                }))
              }
            />
          </div>
          <div className="admin-form-grid-3" style={{ marginTop: "0.9rem" }}>
            <AdminTextInput
              id="simple-sale-start"
              label="Sale starts at (optional)"
              type="datetime-local"
              value={firstVar.saleStartsAt}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  variants: [{ ...p.variants[0], saleStartsAt: e.target.value }],
                }))
              }
            />
            <AdminTextInput
              id="simple-sale-end"
              label="Sale ends at (optional)"
              type="datetime-local"
              value={firstVar.saleEndsAt}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  variants: [{ ...p.variants[0], saleEndsAt: e.target.value }],
                }))
              }
            />
            <AdminNumberInput
              id="simple-max-order"
              label="Max qty per order (default 10)"
              min="1"
              max="50"
              value={firstVar.maxOrderQuantity ?? ""}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  variants: [
                    {
                      ...p.variants[0],
                      maxOrderQuantity: e.target.value ? Number(e.target.value) : null,
                    },
                  ],
                }))
              }
            />
          </div>
        </AdminSectionPanel>
      ) : (
        <AdminSectionPanel
          title="Variable Product Pricing"
          description="Variable products use authoritative per-variant SKU pricing configured in the Variations tab."
          actions={
            <AdminButton size="sm" variant="secondary" onClick={onOpenVariations}>
              Open Variations tab
            </AdminButton>
          }
        >
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--admin-muted)" }}>
            {form.variants.length} SKU variant(s) configured. Each active SKU maintains independent regular/sale prices and sale date windows.
          </p>
        </AdminSectionPanel>
      )}

      <AdminSectionPanel
        title="Online Purchase Activation Safeguards"
        description="Published products may showcase specifications while purchasing remains disabled until all commercial prerequisites are verified."
      >
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <AdminSwitch
            id="purchase-enabled-toggle"
            label="Enable customer Add to Cart & Buy Now purchasing"
            description="Requires Published/Visible status, HSN + GST, active priced SKU, managed stock, weight/dimensions, and matching active ShippingWeightSlab."
            disabled={!canConfigureTax}
            checked={form.purchaseEnabled}
            onChange={(checked) => setForm((p) => ({ ...p, purchaseEnabled: checked }))}
          />
          {readiness ? (
            <div style={{ display: "grid", gap: "0.35rem", padding: "0.75rem", borderRadius: "8px", background: "var(--admin-bg)" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: readiness.ready ? "var(--admin-success)" : "var(--admin-warning)" }}>
                {readiness.ready ? "All commercial purchase prerequisites satisfied" : "Remaining prerequisites before purchase activation:"}
              </span>
              {readiness.reasons.map((r, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", color: "var(--admin-muted)" }}>
                  <XCircle size={14} style={{ color: "var(--admin-warning)", flexShrink: 0 }} aria-hidden="true" />
                  <span>{r}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </AdminSectionPanel>
    </div>
  );
}

/* ---------- TAB 5: PRODUCT INVENTORY ---------- */
export function ProductInventoryTab({
  form,
  setForm,
  canAdjustInventory,
  isNewProduct,
  onStockAdjusted,
}: {
  form: ProductEditorFormState;
  setForm: (updater: (prev: ProductEditorFormState) => ProductEditorFormState) => void;
  canAdjustInventory: boolean;
  isNewProduct: boolean;
  onStockAdjusted: () => Promise<void>;
}) {
  const { pushToast } = useAdminToast();
  const [adjustTarget, setAdjustTarget] = useState<ProductEditorFormState["variants"][number] | null>(null);
  const [mode, setMode] = useState<AdminInventoryAdjustmentMode>("SET_COUNT");
  const [qty, setQty] = useState("0");
  const [reason, setReason] = useState<AdminInventoryReasonCode>("RECOUNT");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitAdjustment() {
    if (!adjustTarget?.id) return;
    setBusy(true);
    try {
      const res = await fetch("/api/catalogue/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variantId: adjustTarget.id,
          mode,
          quantity: Number(qty),
          reason,
          notes,
          enableStockManagement: true,
        }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!res.ok || body.ok !== true) {
        pushToast({ title: body.error?.message || "Stock adjustment failed", tone: "danger" });
        return;
      }
      pushToast({ title: `Updated stock for ${adjustTarget.sku}`, tone: "success" });
      setAdjustTarget(null);
      await onStockAdjusted();
    } catch {
      pushToast({ title: "Network error adjusting stock", tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminSectionPanel
      title="SKU Inventory & Low-Stock Thresholds"
      description="Physical stock counts never change passively when saving other product fields — use audited stock adjustments below."
    >
      {isNewProduct ? (
        <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--admin-muted)" }}>
          Save this draft product first to configure initial audited stock counts for its SKUs. You can still pre-set stock management and low-stock thresholds below.
        </p>
      ) : null}

      <div style={{ display: "grid", gap: "0.85rem", marginTop: isNewProduct ? "0.85rem" : 0 }}>
        {form.variants.map((v, idx) => (
          <div
            key={v.id ?? `${v.sku}-${idx}`}
            style={{
              padding: "0.85rem",
              borderRadius: "10px",
              border: "1px solid var(--admin-border)",
              background: "var(--admin-bg)",
              display: "grid",
              gap: "0.75rem",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
              <div>
                <strong style={{ fontFamily: "ui-monospace, monospace", color: "var(--admin-navy)" }}>
                  {v.sku || `Variant #${idx + 1}`}
                </strong>
                <div style={{ fontSize: "0.8rem", color: "var(--admin-muted)", marginTop: "0.15rem" }}>
                  Physical: {v.stockQuantity ?? "Unconfigured"} · Reserved: {v.reservedQuantity} · Available:{" "}
                  {v.availableQuantity ?? "Unconfigured"}
                </div>
              </div>
              {v.id && canAdjustInventory ? (
                <AdminButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setAdjustTarget(v);
                    setMode("SET_COUNT");
                    setQty(String(v.stockQuantity ?? 0));
                    setReason(v.stockQuantity === null ? "OPENING_STOCK" : "RECOUNT");
                    setNotes("");
                  }}
                >
                  Adjust / reconcile stock
                </AdminButton>
              ) : null}
            </div>

            <div className="admin-form-grid-3">
              <AdminSwitch
                id={`inv-manage-${idx}`}
                label="Track SKU stock quantity"
                checked={v.manageStock}
                onChange={(checked) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[idx] = { ...next[idx], manageStock: checked };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminSwitch
                id={`inv-backorder-${idx}`}
                label="Allow backorders"
                checked={v.allowBackorders}
                onChange={(checked) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[idx] = { ...next[idx], allowBackorders: checked };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminNumberInput
                id={`inv-threshold-${idx}`}
                label="Low-stock alert threshold"
                min="0"
                placeholder="Optional integer"
                value={v.lowStockThreshold ?? ""}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[idx] = {
                      ...next[idx],
                      lowStockThreshold: e.target.value === "" ? null : Number(e.target.value),
                    };
                    return { ...p, variants: next };
                  })
                }
              />
            </div>
          </div>
        ))}
      </div>

      <AdminModalDialog
        open={adjustTarget !== null}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.sku ?? ""}`}
        description="Creates an audited InventoryMovement entry inside a locked database transaction."
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </AdminButton>
            <AdminButton variant="primary" disabled={busy} onClick={() => void submitAdjustment()}>
              {busy ? "Recording..." : "Apply adjustment"}
            </AdminButton>
          </>
        }
      >
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <AdminSelect
            id="pdp-inv-mode"
            label="Adjustment mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as AdminInventoryAdjustmentMode)}
            options={[
              { value: "INCREASE", label: "Increase stock (+ units)" },
              { value: "DECREASE", label: "Decrease stock (- units)" },
              { value: "SET_COUNT", label: "Set physical count (reconciliation)" },
            ]}
          />
          <AdminNumberInput
            id="pdp-inv-qty"
            label={mode === "SET_COUNT" ? "New physical stock count" : "Adjustment quantity"}
            min={mode === "SET_COUNT" ? "0" : "1"}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
          <AdminSelect
            id="pdp-inv-reason"
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as AdminInventoryReasonCode)}
            options={adminInventoryReasons.map((r) => ({ value: r.value, label: r.label }))}
          />
          <AdminTextarea
            id="pdp-inv-notes"
            label="Notes (optional)"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </AdminModalDialog>
    </AdminSectionPanel>
  );
}

/* ---------- TAB 6: VARIATIONS (VARIABLE PRODUCTS ONLY) ---------- */
export function ProductVariationsTab({
  form,
  setForm,
  reusableAttributes,
}: {
  form: ProductEditorFormState;
  setForm: (updater: (prev: ProductEditorFormState) => ProductEditorFormState) => void;
  reusableAttributes: AdminCatalogueAttributeDto[];
}) {
  const { pushToast } = useAdminToast();
  const [selectedAttrId, setSelectedAttrId] = useState(reusableAttributes[0]?.id ?? "");
  const [selectedValueSlugs, setSelectedValueSlugs] = useState<Record<string, string[]>>({});
  const [editingVarIndex, setEditingVarIndex] = useState<number | null>(null);

  function addReusableAttribute() {
    const attr = reusableAttributes.find((a) => a.id === selectedAttrId);
    if (!attr) return;
    if (form.attributes.some((a) => a.key === attr.slug)) {
      pushToast({ title: `Attribute "${attr.name}" is already assigned.`, tone: "info" });
      return;
    }
    setForm((prev) => ({
      ...prev,
      attributes: [
        ...prev.attributes,
        {
          name: attr.name,
          key: attr.slug,
          values: attr.values.filter((v) => v.isActive).map((v) => ({ label: v.label, key: v.slug })),
        },
      ],
    }));
  }

  function generateCombinations() {
    const activeAttrs = form.attributes
      .map((a) => {
        const chosenKeys = selectedValueSlugs[a.key];
        const vals =
          chosenKeys && chosenKeys.length > 0
            ? a.values.filter((v) => chosenKeys.includes(v.key))
            : a.values;
        return { ...a, values: vals };
      })
      .filter((a) => a.values.length > 0);

    if (activeAttrs.length === 0) {
      pushToast({ title: "Assign at least one attribute with active values first.", tone: "warning" });
      return;
    }

    let combos: { attributeKey: string; attributeName: string; valueKey: string; valueLabel: string }[][] = [[]];
    for (const attr of activeAttrs) {
      const next: typeof combos = [];
      for (const prefix of combos) {
        for (const val of attr.values) {
          next.push([
            ...prefix,
            { attributeKey: attr.key, attributeName: attr.name, valueKey: val.key, valueLabel: val.label },
          ]);
        }
      }
      combos = next;
      if (combos.length > maxVariableCombinations) {
        pushToast({
          title: `Combination limit exceeded (max ${maxVariableCombinations}). Select fewer option values.`,
          tone: "warning",
        });
        return;
      }
    }

    const baseSlug = normalizeCatalogueSlug(form.slug || form.name || "SKU").toUpperCase().slice(0, 20);
    setForm((prev) => {
      const existingBySignature = new Map(
        prev.variants.map((v) => [
          v.selections
            .map((s) => `${s.attributeKey}=${s.valueKey}`)
            .sort()
            .join("|"),
          v,
        ]),
      );

      const nextVariants = combos.map((sel) => {
        const sig = sel
          .map((s) => `${s.attributeKey}=${s.valueKey}`)
          .sort()
          .join("|");
        const existing = existingBySignature.get(sig);
        if (existing) return existing;
        const suffix = sel.map((s) => s.valueKey.toUpperCase()).join("-");
        return {
          sku: `${baseSlug}-${suffix}`.slice(0, 80),
          isActive: true,
          combinationKey: sig,
          selections: sel,
          regularPrice: "",
          salePrice: "",
          saleStartsAt: "",
          saleEndsAt: "",
          manageStock: false,
          allowBackorders: false,
          stockQuantity: null,
          reservedQuantity: 0,
          availableQuantity: null,
          lowStockThreshold: null,
          maxOrderQuantity: null,
          weightGrams: "",
          lengthMm: "",
          widthMm: "",
          heightMm: "",
          imageId: null,
          imageStorageKey: null,
          hasHistoricalReferences: false,
        };
      });

      // Preserve historically referenced variants that weren't regenerated so history isn't broken
      for (const old of prev.variants) {
        if (old.hasHistoricalReferences && !nextVariants.some((n) => n.id === old.id)) {
          nextVariants.push({ ...old, isActive: false });
        }
      }

      return { ...prev, variants: nextVariants };
    });
  }

  const editingVariant = editingVarIndex !== null ? form.variants[editingVarIndex] ?? null : null;

  return (
    <div style={{ display: "grid", gap: "1.15rem" }}>
      <AdminSectionPanel
        title="Product Attributes & Combination Builder"
        description="Assign reusable attributes and generate bounded unique combinations without duplicating SKUs."
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", alignItems: "flex-end", marginBottom: "1rem" }}>
          <div style={{ minWidth: "220px", flex: 1 }}>
            <AdminSelect
              id="reusable-attr-select"
              label="Reusable attribute definition"
              value={selectedAttrId}
              onChange={(e) => setSelectedAttrId(e.target.value)}
              options={
                reusableAttributes.length > 0
                  ? reusableAttributes.map((a) => ({ value: a.id, label: `${a.name} (${a.values.length} values)` }))
                  : [{ value: "", label: "No active attributes configured" }]
              }
            />
          </div>
          <AdminButton variant="secondary" disabled={!selectedAttrId} onClick={addReusableAttribute}>
            <Plus size={15} aria-hidden="true" />
            <span>Add attribute</span>
          </AdminButton>
          <AdminButton variant="primary" disabled={form.attributes.length === 0} onClick={generateCombinations}>
            <Sparkles size={15} aria-hidden="true" />
            <span>Generate combinations</span>
          </AdminButton>
        </div>

        {form.attributes.length === 0 ? (
          <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--admin-muted)" }}>
            Select an attribute above (e.g. Pack Size) to configure product variations.
          </p>
        ) : (
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {form.attributes.map((attr) => {
              const checkedList = selectedValueSlugs[attr.key] ?? attr.values.map((v) => v.key);
              return (
                <div
                  key={attr.key}
                  style={{
                    padding: "0.75rem 0.9rem",
                    borderRadius: "8px",
                    border: "1px solid var(--admin-border)",
                    background: "var(--admin-bg)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                    <strong style={{ color: "var(--admin-navy)" }}>{attr.name}</strong>
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setForm((p) => ({ ...p, attributes: p.attributes.filter((a) => a.key !== attr.key) }))
                      }
                    >
                      Remove
                    </AdminButton>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
                    {attr.values.map((val) => (
                      <AdminCheckbox
                        key={val.key}
                        id={`var-opt-${attr.key}-${val.key}`}
                        label={val.label}
                        checked={checkedList.includes(val.key)}
                        onChange={(checked) => {
                          setSelectedValueSlugs((prev) => {
                            const cur = prev[attr.key] ?? attr.values.map((v) => v.key);
                            return {
                              ...prev,
                              [attr.key]: checked
                                ? Array.from(new Set([...cur, val.key]))
                                : cur.filter((k) => k !== val.key),
                            };
                          });
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AdminSectionPanel>

      <AdminSectionPanel
        title={`SKU Variants (${form.variants.length})`}
        description="Compact variant overview. Click Configure on any row to edit detailed pricing, sale dates, weight, dimensions, and variant image."
      >
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Options</th>
                <th>Regular / Sale</th>
                <th>Stock</th>
                <th>Weight</th>
                <th>Status</th>
                <th style={{ textAlign: "right" }}>Configure</th>
              </tr>
            </thead>
            <tbody>
              {form.variants.map((v, idx) => (
                <tr key={v.id ?? `${v.sku}-${idx}`}>
                  <td style={{ fontFamily: "ui-monospace, monospace", fontWeight: 600 }}>{v.sku || "—"}</td>
                  <td>{v.selections.map((s) => `${s.attributeName}: ${s.valueLabel}`).join(", ") || "Unassigned"}</td>
                  <td style={{ fontVariantNumeric: "tabular-nums" }}>
                    {v.regularPrice ? `₹${v.regularPrice}` : "Unpriced"}
                    {v.salePrice ? ` (Sale ₹${v.salePrice})` : ""}
                  </td>
                  <td>{v.stockQuantity ?? "Unconfigured"}</td>
                  <td>{v.weightGrams ? `${v.weightGrams} g` : "—"}</td>
                  <td>
                    <AdminStatusBadge tone={v.isActive ? "success" : "neutral"}>
                      {v.isActive ? "Active" : "Archived"}
                    </AdminStatusBadge>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <div style={{ display: "inline-flex", gap: "0.25rem" }}>
                      <AdminButton size="sm" variant="secondary" onClick={() => setEditingVarIndex(idx)}>
                        <SlidersHorizontal size={14} aria-hidden="true" />
                        <span>Configure</span>
                      </AdminButton>
                      {!v.hasHistoricalReferences && form.variants.length > 1 ? (
                        <AdminButton
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove variant ${v.sku}`}
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              variants: p.variants.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </AdminButton>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminSectionPanel>

      <AdminSidePanel
        open={editingVariant !== null && editingVarIndex !== null}
        onClose={() => setEditingVarIndex(null)}
        title={`Configure Variant — ${editingVariant?.sku || ""}`}
        description={editingVariant?.selections.map((s) => `${s.attributeName}: ${s.valueLabel}`).join(" · ")}
        footer={
          <AdminButton variant="primary" onClick={() => setEditingVarIndex(null)}>
            Done
          </AdminButton>
        }
      >
        {editingVariant && editingVarIndex !== null ? (
          <div style={{ display: "grid", gap: "0.95rem" }}>
            <AdminTextInput
              id="var-drawer-sku"
              label="SKU code"
              required
              disabled={editingVariant.hasHistoricalReferences}
              hint={editingVariant.hasHistoricalReferences ? "Referenced SKUs cannot be renamed." : undefined}
              value={editingVariant.sku}
              onChange={(e) =>
                setForm((p) => {
                  const next = [...p.variants];
                  next[editingVarIndex] = { ...next[editingVarIndex], sku: e.target.value };
                  return { ...p, variants: next };
                })
              }
            />
            <AdminSwitch
              id="var-drawer-active"
              label="Active sellable SKU"
              checked={editingVariant.isActive}
              onChange={(checked) =>
                setForm((p) => {
                  const next = [...p.variants];
                  next[editingVarIndex] = { ...next[editingVarIndex], isActive: checked };
                  return { ...p, variants: next };
                })
              }
            />
            <div className="admin-form-grid-2">
              <AdminNumberInput
                id="var-drawer-reg"
                label="Regular Price (INR)"
                step="0.01"
                value={editingVariant.regularPrice}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], regularPrice: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminNumberInput
                id="var-drawer-sale"
                label="Sale Price (INR)"
                step="0.01"
                value={editingVariant.salePrice}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], salePrice: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
            </div>
            <div className="admin-form-grid-2">
              <AdminTextInput
                id="var-drawer-sstart"
                label="Sale starts at"
                type="datetime-local"
                value={editingVariant.saleStartsAt}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], saleStartsAt: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminTextInput
                id="var-drawer-send"
                label="Sale ends at"
                type="datetime-local"
                value={editingVariant.saleEndsAt}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], saleEndsAt: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
            </div>
            <div className="admin-form-grid-2">
              <AdminNumberInput
                id="var-drawer-maxqty"
                label="Max qty per order"
                min="1"
                max="50"
                value={editingVariant.maxOrderQuantity ?? ""}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = {
                      ...next[editingVarIndex],
                      maxOrderQuantity: e.target.value ? Number(e.target.value) : null,
                    };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminNumberInput
                id="var-drawer-weight"
                label="Packaged shipment weight (g)"
                step="0.01"
                value={editingVariant.weightGrams}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], weightGrams: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
            </div>
            <div className="admin-form-grid-3">
              <AdminNumberInput
                id="var-drawer-l"
                label="Length (mm)"
                step="0.01"
                value={editingVariant.lengthMm}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], lengthMm: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminNumberInput
                id="var-drawer-w"
                label="Width (mm)"
                step="0.01"
                value={editingVariant.widthMm}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], widthMm: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
              <AdminNumberInput
                id="var-drawer-h"
                label="Height (mm)"
                step="0.01"
                value={editingVariant.heightMm}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[editingVarIndex] = { ...next[editingVarIndex], heightMm: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
            </div>
            <AdminSelect
              id="var-drawer-img"
              label="Variation-specific gallery image"
              value={editingVariant.imageStorageKey ?? ""}
              onChange={(e) =>
                setForm((p) => {
                  const next = [...p.variants];
                  next[editingVarIndex] = {
                    ...next[editingVarIndex],
                    imageStorageKey: e.target.value || null,
                  };
                  return { ...p, variants: next };
                })
              }
              options={[
                { value: "", label: "Use primary product image" },
                ...form.images.map((img, i) => ({
                  value: img.storageKey,
                  label: `Gallery #${i + 1}: ${img.alt || img.storageKey}`,
                })),
              ]}
            />
          </div>
        ) : null}
      </AdminSidePanel>
    </div>
  );
}

/* ---------- TAB 7: SHIPPING ---------- */
export function ProductShippingTab({ form, setForm }: Omit<TabProps, "canUploadMedia">) {
  return (
    <AdminSectionPanel
      title="Packaged Weight & Dimensions"
      description="RV Brothers uses exclusively weight-based India shipping slabs summed across ordered SKUs (no zone, distance, or courier-rate overrides). Enter actual packaged shipment weight in grams, not just net product contents."
    >
      <div style={{ display: "grid", gap: "0.85rem" }}>
        {form.variants.map((v, idx) => (
          <div
            key={v.id ?? `${v.sku}-${idx}`}
            style={{
              padding: "0.85rem",
              borderRadius: "8px",
              border: "1px solid var(--admin-border)",
              background: "var(--admin-bg)",
              display: "grid",
              gap: "0.75rem",
            }}
          >
            <strong style={{ fontFamily: "ui-monospace, monospace", color: "var(--admin-navy)" }}>
              {v.sku || `SKU #${idx + 1}`}
            </strong>
            <div className="admin-form-grid-2">
              <AdminNumberInput
                id={`ship-weight-${idx}`}
                label="Packaged shipment weight (grams)"
                step="0.01"
                min="0"
                value={v.weightGrams}
                onChange={(e) =>
                  setForm((p) => {
                    const next = [...p.variants];
                    next[idx] = { ...next[idx], weightGrams: e.target.value };
                    return { ...p, variants: next };
                  })
                }
              />
              <div className="admin-form-grid-3">
                <AdminNumberInput
                  id={`ship-len-${idx}`}
                  label="Length (mm)"
                  step="0.01"
                  min="0"
                  value={v.lengthMm}
                  onChange={(e) =>
                    setForm((p) => {
                      const next = [...p.variants];
                      next[idx] = { ...next[idx], lengthMm: e.target.value };
                      return { ...p, variants: next };
                    })
                  }
                />
                <AdminNumberInput
                  id={`ship-wid-${idx}`}
                  label="Width (mm)"
                  step="0.01"
                  min="0"
                  value={v.widthMm}
                  onChange={(e) =>
                    setForm((p) => {
                      const next = [...p.variants];
                      next[idx] = { ...next[idx], widthMm: e.target.value };
                      return { ...p, variants: next };
                    })
                  }
                />
                <AdminNumberInput
                  id={`ship-hei-${idx}`}
                  label="Height (mm)"
                  step="0.01"
                  min="0"
                  value={v.heightMm}
                  onChange={(e) =>
                    setForm((p) => {
                      const next = [...p.variants];
                      next[idx] = { ...next[idx], heightMm: e.target.value };
                      return { ...p, variants: next };
                    })
                  }
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </AdminSectionPanel>
  );
}

/* ---------- TAB 8: SEO ---------- */
export function ProductSeoTab({
  form,
  setForm,
  slugHistory,
  canConfigureSeo,
}: {
  form: ProductEditorFormState;
  setForm: (updater: (prev: ProductEditorFormState) => ProductEditorFormState) => void;
  slugHistory: AdminProductDetailDto["slugHistory"];
  canConfigureSeo: boolean;
}) {
  const previewTitle = form.seo.title.trim() || `${form.name || "Product Name"} | RV Brothers Business Consortium`;
  const previewDesc =
    form.seo.description.trim() ||
    form.shortDescription.trim() ||
    `Explore ${form.name || "product"} from RV Brothers Business Consortium.`;
  const previewSlug = normalizeCatalogueSlug(form.slug || form.name || "product-slug");

  return (
    <div style={{ display: "grid", gap: "1.15rem" }}>
      <AdminSectionPanel
        title="Search Engine & Social Metadata"
        description="Published slug changes automatically record permanent redirects in ProductSlugHistory to protect existing backlinks."
      >
        <div style={{ display: "grid", gap: "0.95rem" }}>
          <div className="admin-form-grid-2">
            <AdminTextInput
              id="seo-slug"
              label="Product URL slug"
              required
              disabled={!canConfigureSeo}
              value={form.slug}
              onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
              hint={`Public path: /shop/${previewSlug}`}
            />
            <AdminTextInput
              id="seo-focus-keyword"
              label="Focus keyword (internal guidance)"
              disabled={!canConfigureSeo}
              value={form.seo.focusKeyword}
              onChange={(e) => setForm((p) => ({ ...p, seo: { ...p.seo, focusKeyword: e.target.value } }))}
            />
          </div>

          <AdminTextInput
            id="seo-title"
            label="SEO title"
            disabled={!canConfigureSeo}
            value={form.seo.title}
            onChange={(e) => setForm((p) => ({ ...p, seo: { ...p.seo, title: e.target.value } }))}
            hint={`${form.seo.title.length} / ${productSeoGuidance.titleRecommendedMax} recommended chars (max ${productSeoGuidance.titleMax})`}
          />

          <AdminTextarea
            id="seo-description"
            label="Meta description"
            rows={2}
            disabled={!canConfigureSeo}
            value={form.seo.description}
            onChange={(e) => setForm((p) => ({ ...p, seo: { ...p.seo, description: e.target.value } }))}
            hint={`${form.seo.description.length} / ${productSeoGuidance.descriptionRecommendedMax} recommended chars (max ${productSeoGuidance.descriptionMax})`}
          />

          <div className="admin-form-grid-2">
            <AdminTextInput
              id="seo-canonical-url"
              label="Canonical URL override (optional HTTPS)"
              placeholder="https://rvbrothers.in/shop/..."
              disabled={!canConfigureSeo}
              value={form.seo.canonicalUrl}
              onChange={(e) => setForm((p) => ({ ...p, seo: { ...p.seo, canonicalUrl: e.target.value } }))}
            />
            <AdminSelect
              id="seo-og-image"
              label="Social sharing image (Open Graph)"
              disabled={!canConfigureSeo}
              value={form.seo.openGraphImageKey ?? ""}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  seo: { ...p.seo, openGraphImageKey: e.target.value || null },
                }))
              }
              options={[
                { value: "", label: "Use primary product image" },
                ...form.images.map((img, i) => ({
                  value: img.storageKey,
                  label: `Gallery #${i + 1}: ${img.alt || img.storageKey}`,
                })),
              ]}
            />
          </div>

          <div className="admin-form-grid-2">
            <AdminTextInput
              id="seo-og-title"
              label="Open Graph title (optional)"
              disabled={!canConfigureSeo}
              value={form.seo.openGraphTitle}
              onChange={(e) => setForm((p) => ({ ...p, seo: { ...p.seo, openGraphTitle: e.target.value } }))}
            />
            <AdminTextInput
              id="seo-og-desc"
              label="Open Graph description (optional)"
              disabled={!canConfigureSeo}
              value={form.seo.openGraphDescription}
              onChange={(e) => setForm((p) => ({ ...p, seo: { ...p.seo, openGraphDescription: e.target.value } }))}
            />
          </div>

          <AdminSwitch
            id="seo-indexable"
            label="Allow search indexing when production site is enabled"
            disabled={!canConfigureSeo}
            checked={form.seo.indexable}
            onChange={(checked) => setForm((p) => ({ ...p, seo: { ...p.seo, indexable: checked } }))}
          />
        </div>
      </AdminSectionPanel>

      <AdminSectionPanel title="Search Result Preview">
        <div className="admin-seo-preview-box">
          <div style={{ fontSize: "0.78rem", color: "#2C6B43", marginBottom: "0.2rem" }}>
            https://rvbrothers.in/shop/{previewSlug}
          </div>
          <div style={{ fontSize: "1.06rem", fontWeight: 600, color: "#1a0dab", marginBottom: "0.25rem" }}>
            {previewTitle}
          </div>
          <div style={{ fontSize: "0.86rem", color: "#4d5156", lineHeight: 1.45 }}>
            {previewDesc}
          </div>
        </div>
      </AdminSectionPanel>

      {slugHistory.length > 0 ? (
        <AdminSectionPanel title="Historical Slug Redirects" description="Permanent 308 redirects active for older published product URLs.">
          <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "0.85rem", color: "var(--admin-muted)" }}>
            {slugHistory.map((h) => (
              <li key={h.id}>
                <code>/shop/{h.oldSlug}</code> → <code>/shop/{previewSlug}</code>
              </li>
            ))}
          </ul>
        </AdminSectionPanel>
      ) : null}
    </div>
  );
}
