import type { ReactNode } from "react";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { CartProvider } from "@/components/cart/cart-context";
import { CartUiProvider } from "@/components/cart/cart-ui-context";
import { CookieConsentProvider } from "@/components/privacy/cookie-consent";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { cartFunctionalityEnabled, checkoutFunctionalityEnabled } from "@/lib/cart-preview";
import { getInitialCart } from "@/lib/cart-relay";
import { getCatalogue } from "@/lib/catalogue";
import { requireSitePreview } from "@/lib/preview";
import { pageRobots } from "@/lib/seo";
import { getPublicWebsiteConfig } from "@/lib/website-config";

export function generateMetadata() {
  return { robots: pageRobots() };
}

export default async function PreviewLayout({ children }: { children: ReactNode }) {
  await requireSitePreview();
  const [catalogue, initial, siteConfig] = await Promise.all([
    getCatalogue(),
    getInitialCart(),
    getPublicWebsiteConfig(),
  ]);

  return (
    <CookieConsentProvider config={siteConfig.cookieConsent} analytics={siteConfig.analytics}>
      <CartProvider
        initialCart={initial.cart}
        initialFailed={initial.failed}
        cartEnabled={cartFunctionalityEnabled()}
        checkoutEnabled={checkoutFunctionalityEnabled()}
      >
        <CartUiProvider>
          <SiteHeader catalogue={catalogue} siteConfig={siteConfig} />
          <main id="main-content" tabIndex={-1}>{children}</main>
          <SiteFooter siteConfig={siteConfig} />
          <CartDrawer />
        </CartUiProvider>
      </CartProvider>
    </CookieConsentProvider>
  );
}
