# Design system

Current palette amendment: primary accent `#126B5E`, hover `#0C5147`, ink `#192C29`, soft green neutrals, and lime `#D6EF8C`. This supersedes the blue accent recorded below.

## Current direction — Modern business ecosystem (awaiting review)

The owner rejected the warm editorial iteration below. The active public-site design uses bold Plus Jakarta Sans headings, Inter interface text, deep ink `#142036`, blue `#3559E8`, lime `#D6EF8C`, white and cool surfaces `#F1F4F9`. Rounded, layered cards and relevant division/product imagery replace serif minimalism and landscape photography. `design-language.css` is the active scoped implementation. Historical sections below are not the current approved direction.

## Phase II — Warm Editorial Luxury

The owner selected a complete replacement of the original visual language with Warm Editorial Luxury. This implementation awaits visual approval. It uses ivory paper surfaces, charcoal typography, muted bronze accents, expressive system-serif display headings, fine rules, square framing, and asymmetric editorial compositions. The homepage uses a split text/photography spread; products use a borderless collection; cart and checkout use paper-style columns and ledger summaries. The shared footer has a large typographic masthead.

`website/src/app/design-language.css` defines this public-site system within the `rv-v2` body scope. The legacy styles below provide component structure and historical context. The phase-II scope takes precedence over legacy visual rules, including route-loaded styles. Existing self-hosted Inter remains the interface font; Georgia supplies the display typography without another font download. Motion retains reduced-motion support.

| Current role | Colour |
| --- | --- |
| Charcoal / primary text | #292820 |
| Bronze / accent | #80613B |
| Ivory / primary surface | #FAF8F2 |
| Paper / alternate surface | #EEE9DF |
| Secondary text | #665B49 |
| Borders | #D9D2C5 |

## Original design system (historical)

The original design language was Contemporary Corporate Editorial.

The public website premium redesign is awaiting owner review. It retains the existing palette while reworking the header, editorial hero, product presentation, tracking, cart and checkout surfaces. Entrance, button, drawer and dialog motion is restrained and disabled when reduced motion is requested.

| Role | Colour |
| --- | --- |
| Primary | #102B3F |
| Secondary | #294B60 |
| Alternate background | #F4F5F2 |
| Primary background | #FFFFFF |
| Primary text | #171B1E |
| Secondary text | #697378 |
| Borders | #E2E6E8 |

Use Plus Jakarta Sans for headings and Inter for body and interface text. Use immersive photography, editorial layouts, asymmetry, generous whitespace, minimal shadows, restrained corner radii, premium product presentation, fully responsive layouts, and subtle motion. Avoid generic corporate templates, marketplace styling, excessive cards, glassmorphism, and unnecessary decoration.

## Implementation

The website defines semantic CSS variables in `website/src/app/globals.css` and maps palette and typography tokens to Tailwind CSS. The shared container caps at 1440px and uses fluid gutters. Sections span the viewport and support white and soft-stone surfaces. Secondary text on soft stone uses the darker Secondary colour for readable contrast. The focus ring is adapted for the dark footer. Reduced-motion preferences suppress transitions and animation.

Inter and Plus Jakarta Sans use self-hosted variable WOFF2 assets through `next/font/local`, with font swapping and local fallback. Both font licenses are stored alongside the font files.

| Type role | Mobile | Desktop |
| --- | --- | --- |
| Hero | 36–44px | 64–80px |
| Page | 32–40px | 48–60px |
| Section | 28–34px | 36–48px |
| Subheading | 24–30px | 24–30px |
| Body | 15–16px | 15–16px |

`Container`, `Section`, and `SectionHeading` establish spacing and typography. Choose the heading level with `as` and the visual role with `size`. `Button` supports primary, secondary and quiet variants. `TextLink` is for navigation. `IconButton` requires an accessible label. `Input`, `Textarea`, `Select` and `Checkbox` provide native controls with labels, optional hints and associated error messages.

The sticky header switches to its single-row desktop navigation at 1120px. The business overview link and its submenu disclosure are individually focusable. The mobile drawer uses a native modal dialog and keeps the cart accessible from the closed header. The footer uses Midnight Blue, original light artwork, verified contact details, and navigation grouped by purpose.

## Preview access

The shared shell and 16 placeholders are available under `npm run dev:website`. A production-mode server returns HTTP 404 for these routes by default. For a restricted staging environment, set the server-only `ENABLE_SITE_PREVIEW=true`. Preview pages include noindex metadata. The development-only website-side backend check is `GET /api/health/backend`.


## Product discovery in the shared header

The Products disclosure follows the existing business navigation pattern and uses compact original product thumbnails. The search control shares the existing utility row and opens a viewport-sized panel on mobile. The panel supports Tab, arrow keys within results, Escape and a labelled clear action. The mobile navigation drawer includes a separate Products disclosure. Product cards retain their image proportions, typography, palette and Midnight Blue action. When approved reviews exist, an aligned compact row shows the average and count. Prices use INR and support a single amount, a range or an unavailable state.

## Phase 4C & Phase 4C.1 individual product pages

Product detail pages (`/shop/[slug]`) use a 47% / 53% two-column desktop introduction (`Home > Products > Product Name` breadcrumb, sticky left gallery column `top: 6.5rem` on desktop viewports `>= 64rem` wide and `>= 40rem` tall with rounded `#F6F7F4` gallery stage, vertical thumbnails on the left when multiple images exist, and `<dialog>` zoom lightbox; brand, heading, clickable rating link, INR pricing with genuine savings badge when applicable, package information, semantic bullet-point short description with restrained `#2C6B43` / `#EAF2EC` green check-circle icons, variation controls when 2+ combinations exist, rounded quantity stepper, Midnight Blue `Buy Now` primary and white/Midnight Blue-bordered `Add to Cart` secondary actions, compact `PaymentTrustStrip`, and product support / share links on the right). Beneath the intro, modern underline tabs (`Description`, `Additional Information`, `Reviews`) keep mobile compact with `Description` open initially and adapt `Description` between two-column (main description left, optional supporting image/heading/rich-text right) and single-column (when supporting content is disabled or absent). `Reviews` features circular initials avatars and customer-facing summary counts; `Related Products` uses the compact horizontal `ProductCard` variant (`variant="compact"`), leaving homepage and FMCG `ProductCard` grids unchanged.

## Phase 4D inline review submission

Within the Reviews tab summary, a `"Share your experience"` callout with a Midnight Blue `Write a Review` button expands an inline Soft Stone submission panel (`#pdp-review-form-panel`). It uses an interactive 5-star `radiogroup`, two-column desktop / single-column mobile name and private email inputs, optional title, multiline review with character counter, Privacy Policy acknowledgement link, Cloudflare Turnstile widget, accessible validation feedback preserving entered text on recoverable errors, and a moderated-pending confirmation banner without altering public counts.

## Phase 5A & Phase 5B shopping cart page, cart drawer & header integration

The approved header cart control (`SiteHeader`) reflects live total cart item quantities from `CartProvider` across initial SSR loads, refreshes, and product additions without altering header geometry, and opens the global right-side `CartDrawer` (`<dialog id="site-cart-drawer">`, `min(100%, 29rem)` desktop, full-width on narrow mobile, White scrollable item list + Soft Stone `#F4F5F2` pinned summary footer). Confirmed `Add to Cart` actions on `/shop/[slug]` open `CartDrawer` with a Soft Sage (`#EAF2EC`) and Forest Green (`#2C6B43`) confirmation banner (`"<Product Name> added to your cart."`), while recoverable failures keep the drawer closed and show inline alert feedback on the product page.

The dedicated `/cart` page follows Contemporary Corporate Editorial direction: `Home / Shopping Cart` breadcrumb, `YOUR SELECTION` eyebrow, large `Plus Jakarta Sans` `Shopping cart` heading, 64% / 36% (`1.8fr` / `1fr`) two-column desktop layout with sticky right summary, white rounded item surface (`120px` desktop / `84px` mobile Soft Stone product image wells, hairline dividers, rounded capsule quantity controls, tabular numerals, understated `Remove` action, modal `<dialog>` `Clear cart` confirmation), Muted Sage (`#EAEFE9`) `Order summary` surface (Forest Green `Savings included` when verified sale pricing applies, Midnight Blue `Proceed to checkout` linking to `/checkout` when active), restrained `Need assistance?` link, balanced two-column skeleton loading, recoverable load/stale error states, and `"A fresh start."` empty-cart presentation.

## Phase 5C single-page guest checkout

The `/checkout` experience (`website/src/app/(checkout)/`) uses a simplified distraction-free header (genuine RV Brothers logo + contextual return link to `/cart` or the Buy Now source product) and a restrained policy footer while leaving `<SiteHeader>` and `<SiteFooter>` unchanged across the rest of the site. Desktop uses a ~64% / ~36% (`1.78fr` / `1fr`) two-column editorial composition pairing white rounded form sections (`16px` / `1rem` comfortable inputs, top-aligned side-by-side field rows, Soft Stone disclosure cards for separate billing and optional business GST details, truthful pending delivery/payment method panels, and `PaymentTrustStrip`) with a sticky Muted Sage (`#EAEFE9`) `Order summary` panel. Mobile places a collapsible Muted Sage `Show order summary` bar (`aria-expanded`) near the top followed by natural single-column sections and a truthful Midnight Blue `Validate checkout details` primary action with Soft Sage (`#EAF2EC`) confirmation feedback.

## Phase 6B contemporary corporate editorial system

The `/insights` listing and `/insights/[slug]` article pages apply the owner-approved contemporary corporate editorial design using the established palette (`#102B3F`, `#294B60`, `#F4F5F2`, `#FFFFFF`, `#171B1E`, `#697378`, `#E2E6E8`) and Plus Jakarta Sans / Inter typography:
- **Insights listing (`/insights`)**: Soft Stone introduction (`KNOWLEDGE. PERSPECTIVES. PROGRESS.`), 54%/46% Featured Insight spotlight with Midnight Blue content panel (hidden on filtered/paginated views and deduplicated from page 1), right-aligned debounced article search (`InsightsSearch`), rounded Soft Stone / Midnight Blue category pills, borderless 16:10 `ArticleCard` grid (3 columns desktop / 2 tablet / 1 mobile), and restrained pagination.
- **Article detail (`/insights/[slug]`)**: Soft Stone editorial intro, 16:9 wide featured photograph (omitted cleanly for text-led layouts when absent), centred `46rem` (~736px) reading column with `1.8` line height, horizontal-scroll-wrapped tables, click-to-load privacy-enhanced video embeds, restrained inline & sticky-rail share controls, subordinate compact `ProductCard` related products, and Soft Stone `Related insights.` section.

## Phase 6C editorial policy page system

`/privacy-policy`, `/terms-and-conditions`, `/shipping-policy`, and `/return-refund-policy` share a reusable Soft Stone editorial intro (`WEBSITE POLICY`, version & effective date bar, draft preview notice when applicable) paired with a sticky desktop Table of Contents (`17.5rem`), mobile expandable `<details>` TOC, `46rem` readable `PolicyRichText` column with section dividers and scrollable tables, and a contextual grievance/support box.
