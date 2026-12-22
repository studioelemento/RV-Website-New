"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Package, ShoppingBag, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import { useCartUi } from "@/components/cart/cart-ui-context";
import { IconButton } from "@/components/ui/actions";
import { Container } from "@/components/ui/layout";
import { businessLinks, primaryLinks, trackOrder } from "@/lib/navigation";

import type { PublicWebsiteSettingsDto } from "@shared/website-settings";
import { DesktopProducts, HeaderProductSearch, ProductNavigation } from "./header-catalogue";
import type { Catalogue } from "@/lib/catalogue-product";

export function SiteHeader({
  catalogue,
  siteConfig,
}: {
  catalogue: Catalogue;
  siteConfig?: PublicWebsiteSettingsDto;
}) {
  const navItems = siteConfig?.headerNav?.length
    ? [...siteConfig.headerNav].filter((i) => i.isVisible).sort((a, b) => a.displayOrder - b.displayOrder)
    : primaryLinks.map((l, idx) => ({
        id: l.href,
        label: l.label,
        href: l.href,
        isVisible: true,
        displayOrder: idx,
        kind: (l.href === "/businesses" ? "businesses_dropdown" : l.href === "/#products" ? "products_dropdown" : "link") as "link" | "businesses_dropdown" | "products_dropdown",
      }));
  const logoSrc = siteConfig?.branding.primaryLogoUrl || "/brand/rv-brothers-logo.png";
  const logoAlt = siteConfig?.branding.primaryLogoAlt || "";
  const pathname = usePathname();
  const [businessOpen, setBusinessOpen] = useState(false);
  const [drawerBusinessesOpen, setDrawerBusinessesOpen] = useState(false);
  const [drawerProductsOpen, setDrawerProductsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const disclosure = useRef<HTMLLIElement>(null);
  const disclosureButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const { itemCount: cartCount } = useCart();
  const { drawerOpen: cartDrawerOpen, openDrawer: openCartDrawer, closeDrawer: closeCartDrawer } = useCartUi();

  useEffect(() => {
    function updateScroll() { setScrolled(window.scrollY > 12); }
    updateScroll();
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateScroll);
  }, []);

  useEffect(() => {
    if (!businessOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target)) {
        setBusinessOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [businessOpen]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 70rem)");
    function closeAtDesktop() { if (desktop.matches) drawer.current?.close(); }
    desktop.addEventListener("change", closeAtDesktop);
    return () => desktop.removeEventListener("change", closeAtDesktop);
  }, []);

  function current(href: string) {
    if (href === "/insights") {
      return pathname === "/insights" || pathname.startsWith("/insights/") ? ("page" as const) : undefined;
    }
    return pathname === href ? ("page" as const) : undefined;
  }
  function closeDrawer() { drawer.current?.close(); }
  function openDrawer() {
    if (cartDrawerOpen) closeCartDrawer({ restoreFocus: false });
    setDrawerBusinessesOpen(false);
    setDrawerProductsOpen(false);
    drawer.current?.showModal();
  }

  return (
    <header className="site-header" data-scrolled={scrolled}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Container className="site-header-row">
        <Link href="/" aria-label={`${siteConfig?.websiteDisplayName ?? "RV Brothers Business Consortium"} home`} className="brand-link">
          <Image src={logoSrc} alt={logoAlt} width={961} height={215} sizes="(min-width: 80rem) 216px, (min-width: 70rem) 16.8vw, 154px" preload className="brand-image header-logo" unoptimized={logoSrc.startsWith("/media/") || logoSrc.startsWith("https:")} />
        </Link>

        <nav aria-label="Primary" className="desktop-navigation">
          <ul className="desktop-nav-list">
            {navItems.map(({ href, label, kind }) => kind === "businesses_dropdown" ? (
              <li key={href} className="business-disclosure" ref={disclosure}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setBusinessOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && businessOpen) {
                    event.preventDefault();
                    setBusinessOpen(false);
                    disclosureButton.current?.focus();
                  }
                }}>
                <Link href={href} className="desktop-nav-link" aria-current={current(href)}
                  data-active={pathname.startsWith("/businesses/") || undefined}
                  onClick={() => setBusinessOpen(false)}>{label}</Link>
                <IconButton label="Our Businesses submenu" className="business-toggle" ref={disclosureButton}
                  aria-expanded={businessOpen} aria-controls="desktop-business-links"
                  onClick={() => setBusinessOpen(!businessOpen)}>
                  <ChevronDown size={15} aria-hidden="true" />
                </IconButton>
                <ul id="desktop-business-links" className="business-panel" hidden={!businessOpen}>
                  {businessLinks.map((link) => (
                    <li key={link.href}><Link href={link.href} aria-current={current(link.href)}
                      onClick={() => setBusinessOpen(false)}>{link.label}</Link></li>
                  ))}
                </ul>
              </li>
            ) : kind === "products_dropdown" ? <DesktopProducts key={href} catalogue={catalogue} /> : (
              <li key={href}><Link href={href} aria-current={current(href)} className="desktop-nav-link">{label}</Link></li>
            ))}
          </ul>
        </nav>

        <div className="header-actions">
          <HeaderProductSearch catalogue={catalogue} />
          <Link href={trackOrder.href} className="track-order" aria-current={current(trackOrder.href)}>
            <Package size={17} aria-hidden="true" />{trackOrder.label}
          </Link>
          <button
            type="button"
            className="cart-link"
            data-current={pathname === "/cart" || undefined}
            aria-haspopup="dialog"
            aria-expanded={cartDrawerOpen}
            aria-controls="site-cart-drawer"
            aria-label={`Shopping cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
            onClick={(event) => {
              setBusinessOpen(false);
              closeDrawer();
              openCartDrawer({ trigger: event.currentTarget });
            }}
          >
            <ShoppingBag size={22} aria-hidden="true" /><span className="cart-count" aria-hidden="true">{cartCount}</span>
          </button>
          <IconButton label="Open navigation" className="mobile-toggle" aria-haspopup="dialog"
            aria-controls="mobile-navigation" onClick={openDrawer}>
            <Menu size={23} aria-hidden="true" />
          </IconButton>
        </div>
      </Container>

      <dialog ref={drawer} id="mobile-navigation" className="mobile-drawer" aria-label="Site navigation"
        onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}>
        <div className="drawer-inner">
          <div className="drawer-top">
            <Link href="/" aria-label="RV Brothers Business Consortium home" className="brand-link" onClick={closeDrawer}>
              <Image src="/brand/rv-brothers-logo.png" alt="" width={961} height={215} sizes="174px" className="brand-image drawer-logo" />
            </Link>
            <IconButton label="Close navigation" autoFocus onClick={closeDrawer}>
              <X size={23} aria-hidden="true" />
            </IconButton>
          </div>
          <nav aria-label="Mobile">
            <ul className="drawer-links">
              {primaryLinks.map(({ href, label }) => (
                <li key={href}>
                  {href === "/businesses" ? (
                    <>
                      <div className="drawer-business-row">
                        <Link href={href} aria-current={current(href)} onClick={closeDrawer}>{label}</Link>
                        <IconButton label="Our Businesses submenu" className="drawer-business-toggle"
                          aria-expanded={drawerBusinessesOpen} aria-controls="drawer-business-links"
                          onClick={() => setDrawerBusinessesOpen((open) => !open)}>
                          <ChevronDown size={18} aria-hidden="true" />
                        </IconButton>
                      </div>
                      <ul id="drawer-business-links" className="drawer-businesses" hidden={!drawerBusinessesOpen}>
                        {businessLinks.map((link) => <li key={link.href}>
                          <Link href={link.href} aria-current={current(link.href)} onClick={closeDrawer}>{link.label}</Link>
                        </li>)}
                      </ul>
                    </>
                  ) : href === "/#products" ? (
                    <>
                      <div className="drawer-business-row">
                        <Link href={href} onClick={closeDrawer}>{label}</Link>
                        <IconButton label="Products submenu" className="drawer-business-toggle"
                          aria-expanded={drawerProductsOpen} aria-controls="drawer-product-links"
                          onClick={() => setDrawerProductsOpen(open => !open)}>
                          <ChevronDown size={18} aria-hidden />
                        </IconButton>
                      </div>
                      <div id="drawer-product-links" className="drawer-product-links" hidden={!drawerProductsOpen}>
                        {drawerProductsOpen && <ProductNavigation catalogue={catalogue} close={closeDrawer} />}
                      </div>
                    </>
                  ) : <Link href={href} aria-current={current(href)} onClick={closeDrawer}>{label}</Link>}
                </li>
              ))}
            </ul>
            <Link href={trackOrder.href} className="drawer-track" aria-current={current(trackOrder.href)} onClick={closeDrawer}>
              <Package size={18} aria-hidden="true" />{trackOrder.label}
            </Link>
          </nav>
        </div>
      </dialog>
    </header>
  );
}
