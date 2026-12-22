# Admin Homepage Management

- **Route**: `/website/homepage` (`admin/src/app/(shell)/website/homepage/page.tsx`)
- **Permissions**: `corporate.read` (view), `corporate.update` (save draft, reorder, visibility, publish, restore).
- **Sections Managed (8 approved bands)**: Hero, Our Businesses, Our Products, Our Story, Achievements & Commitments, Our Clients, Our Insights, Business Enquiry.
- **Safety**: Idempotent initial seeding from `website/src/content/home.ts` (`ensureDefaultCmsPagesSeeded`) never overwrites subsequent administrator edits.
- **Controls**: Section reordering (Up/Down), visibility toggle, safe typed field view + validated structured JSON view, `Save Draft`, `Publish Live`, `Version History` + `Restore to Draft`, and expiring desktop/mobile draft preview.
