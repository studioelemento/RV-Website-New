# Accessibility Verification (WCAG 2.2 Level AA Audit)

## Scope & Methodology

Evaluated across all 18 customer-facing routes at desktop (`1440px`), laptop (`1280×720`), tablet (`768px`), and mobile (`360px`–`430px`) viewports using automated DOM/landmark assertions (`verify-phase6d.mjs`) alongside manual keyboard and focus-flow verification from Phases 4–6. Automated checks supplement rather than replace full manual assistive-technology testing.

## Verified Controls & Findings

- **Landmarks & Heading Hierarchy**: Every verified route renders exactly one `<h1>` and a single `<main id="main-content" tabIndex={-1}>` landmark paired with `<header>` and `<footer>` (`0` violations across all 18 routes × 8 widths = 144 checks).
- **Skip-to-Content & Keyboard Focus**: `.skip-link` stays visually hidden when unfocused/scrolled and reveals cleanly on `:focus-visible`. Interactive links, category pills, disclosure buttons, and form controls retain visible focus outlines.
- **Disclosures & Drawers**: Desktop `Our Businesses` & `Products` disclosures, mobile navigation `<dialog>`, right-side `CartDrawer` `<dialog>`, `Clear cart` confirmation `<dialog>`, and product gallery lightbox `<dialog>` support Escape dismissal and focus restoration.
- **Forms & Announcements**: Contact enquiries, product review star `radiogroup` + validation errors, guest checkout fields + `POLICY_VERSION_CHANGED` / validation banners, and article `Copy link` status use `aria-invalid`, `aria-describedby`, and `aria-live="polite"` / `role="status"`.
- **Media, Tables & Embeds**: Zero images missing `alt` attributes across all 18 routes. Wide editorial/policy tables scroll horizontally inside `.article-table-wrap` / `.policy-table-wrap` without causing page-level horizontal overflow. Video embeds use click-to-load placeholders with explicit provider disclosures and `title` attributes.
- **Contrast & Reduced Motion**: Brand palette (`#102B3F` Midnight Blue on `#FFFFFF`/`#F4F5F2`, `#697378` Muted Slate for secondary copy) and `prefers-reduced-motion` safeguards are preserved.
