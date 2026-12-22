# Navigation and Branding Management

## Branding (`Settings → Website → Branding`)

Centralises:
- Primary logo (`primaryLogoUrl`, `primaryLogoAlt`)
- White / alternate logo (`whiteLogoUrl`, `whiteLogoAlt`)
- Footer logo (`footerLogoUrl`, `footerLogoAlt`)
- Favicon (`faviconUrl`)
- Default Open Graph social sharing image (`defaultOgImageUrl`, `defaultOgImageAlt`)

Reuses the existing Media Library (`/api/cms/media` → `/media/catalogue/<key>`) and approved `/brand/*` assets. Preserves the approved design tokens, colour palette, and typography — no arbitrary CSS or theme editor is exposed.

## Header Navigation

- Managed under **Settings → Website → Header & Footer**.
- Supports label updates, safe destinations (`/` relative or `https://`), display order, and visibility toggles.
- Preserves the **Our Businesses** dropdown, dynamic **Products** dropdown (live catalogue DB — no duplicate product menu table, no dedicated Shop listing), compact product search, Cart drawer, and **Track Order** link.

## Footer Management

- Supports footer logo, company summary, navigation columns, contact details, social links, copyright text, and legal policy links.
- Preserves the persistent **Cookie Preferences** button (`CookiePreferencesButton`) allowing visitors to withdraw or change cookie consent at any time.
- All links are validated with `isSafeNavigationHref` (blocking `javascript:`, `data:`, `vbscript:`, and `http://` external URLs).
