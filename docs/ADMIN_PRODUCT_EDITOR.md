# Admin product editor (Phase 8A)

## Routes & Header

- `/products/new` (`products.create`) and `/products/[productId]/edit` (`products.read`) share [product-editor-view.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/catalogue/product-editor-view.tsx) and [product-editor-tabs.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/catalogue/product-editor-tabs.tsx).
- Sticky header displays product title, `publication` badge, `purchaseEnabled` badge, dirty-state badge (`Unsaved changes`), `Preview` (opening `/shop/preview/[token]` with browser popup-blocker-safe synchronous window opening), and `Save` / `Save draft`.
- Dirty-state protection warns on browser unload (`beforeunload`) and in-app Back navigation (`Discard unsaved changes?`). All form edits remain intact when validation or concurrency errors (`409`) occur.

## Approved 8-Tab Structure

1. **General**: Name, URL slug, Brand, Category checkboxes, `SIMPLE` / `VARIABLE` selector (locked if variant/order history exists), Publication status, Storefront visibility, Featured toggle & deterministic `Featured Order`, Package information, Specifications editor.
2. **Content (Three Independent Editors)**:
   - **A. Short Description**: Ordered bullet-point editor reusing `ProductShortDescriptionItem` (`Add bullet`, inline edit, keyboard-accessible Move Up/Down, remove, live green check-circle preview).
   - **B. Long Description**: Rich-text editor (`RichTextEditor`) supporting `P`, `H2–H4`, bold, italic, underline (`<u>`), lists, safe links, tables, media library insertion, undo/redo, and sanitized live preview.
   - **C. Optional Supporting Content**: Independent `ProductSupportingContent` enable/disable toggle, optional heading, optional image picker/replacement/removal, alt text, independent `RichTextEditor`, and supporting column preview (supports text-only mode cleanly).
3. **Media**: Multi-image product gallery (`up to 12`), primary image selection (`position = 0`), reordering, alt text editing, and media library picker/upload.
4. **Pricing**: HSN code, GST rate (`%`), live GST-inclusive taxable breakdown preview, simple-product SKU & regular/sale/date windows, and online `purchaseEnabled` readiness checklist.
5. **Inventory**: Read/summary view of variant on-hand, active reserved, available stock, `manageStock`/`allowBackorders`/`lowStockThreshold` flags, and modal audited stock adjustment (`adjustVariantInventory`) without passive stock mutation on unrelated tab saves.
6. **Variations** *(visible only when `type === "VARIABLE"`)*: Reusable attribute selector (`CatalogueAttribute`), option checkboxes, bounded combination builder (`maxVariableCombinations = 60`), compact SKU table, and `AdminSidePanel` per-variant detail editor.
7. **Shipping**: Per-SKU packaged weight in grams and dimensions (`mm`) supporting exclusively weight-based India shipping slabs.
8. **SEO**: Slug & permanent redirect history (`ProductSlugHistory`), SEO title/meta description with character guidance (`60`/`160`), focus keyword, HTTPS canonical override, Open Graph fields, indexable flag, and search preview.
