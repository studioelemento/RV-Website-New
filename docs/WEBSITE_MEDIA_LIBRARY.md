# Website Media Library

- **Route**: `/website/media` (`admin/src/app/(shell)/website/media/page.tsx`)
- **Permissions**: `media.read`, `media.manage`.
- **Storage**: Extends `ProductMediaAsset` (`scope`: `CATALOGUE` | `WEBSITE`, `caption`) and reuses `backend/src/services/storage/media-storage.ts` (`MEDIA_STORAGE_DIR` outside the build output).
- **Upload Security**: Accepts JPEG, PNG, WebP, and AVIF only (max 5 MB, 64–4096 px); verifies magic bytes and dimensions; blocks SVG/HTML; deduplicates identical binaries via SHA-256.
- **Reference Locking**: Archiving is blocked with HTTP `409 ASSET_IN_USE` whenever an asset's `storageKey` is referenced by any `ProductImage` or `CmsPageSection` (`draftJson` or `publishedJson`).
