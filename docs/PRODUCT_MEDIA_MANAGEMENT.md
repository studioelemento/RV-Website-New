# Product media management (Phase 8A)

## Storage abstraction & future deployment

- [media-storage.ts](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/backend/src/services/storage/media-storage.ts) defines a swappable `MediaStorageProvider` interface (`putObject`, `getObject`, `exists`, `deleteObject`).
- Local development writes uploaded product assets (`CatalogueMediaSource.BACKEND_MEDIA`) outside git-tracked `website/public/` and build outputs to `MEDIA_STORAGE_DIR` (defaulting to `<backend>/.media-storage/catalogue/`, ignored in `.gitignore`). Production deployments should configure durable shared object/block storage (`MEDIA_STORAGE_DIR` persistent volume or an S3/R2 provider backed by `MEDIA_PUBLIC_BASE_URL`) rather than ephemeral container storage.
- Existing verified packaging assets (`WEBSITE_PUBLIC` under `/products/*.png|jpg|avif` and `LEGACY_HTTPS`) remain preserved and selectable in [media-picker-modal.tsx](file:///c:/Users/ASUS/Documents/GitHub/RV%20Brothers/admin/src/components/catalogue/media-picker-modal.tsx).

## Upload security & deduplication

- Authenticated `POST /api/v1/admin/catalogue/media` (`media.manage`) validates multipart binary magic bytes and image headers directly in pure TypeScript:
  - **Allowed formats**: JPEG (`FF D8 FF`), PNG (`89 50 4E 47...`), WebP (`RIFF....WEBP`), AVIF (`ftypavif` / `ftypavis`). SVG, HTML, executables, and arbitrary remote URLs are rejected.
  - **Size & dimensions**: `64 bytes – 5 MB`; width & height strictly `64px – 4096px`.
  - **Path traversal prevention**: Generated keys follow `cat-<sha256Prefix>-<uuid>.<ext>` and pass strict path-prefix verification.
  - **Deduplication**: Identical uploads match `ProductMediaAsset.sha256` and reuse existing storage keys without duplicating physical files.
- Deleting a `ProductMediaAsset` checks references across `ProductImage`, `ProductSupportingContent`, and `Brand.logoKey`; referenced uploads are archived (`isArchived: true`) while physical files stay intact. Genuine `WEBSITE_PUBLIC` packaging assets cannot be deleted via API.
