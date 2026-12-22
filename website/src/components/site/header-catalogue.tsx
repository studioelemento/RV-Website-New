"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui/actions";
import { productHref, productPrice, type Catalogue, type CatalogueProduct } from "@/lib/catalogue-product";
import "./header-catalogue.css";

function ProductLinks({ products, showPrice = false, close }: {
  products: CatalogueProduct[];
  showPrice?: boolean;
  close: () => void;
}) {
  return (
    <ul className="header-product-list" role="list">
      {products.map(product => (
        <li key={product.slug}>
          <Link href={productHref(product.slug)} prefetch={false} onClick={close}>
            <span className="header-product-image">
              {product.image && <Image src={product.image.url} alt="" fill sizes="40px" unoptimized={product.image.url.startsWith("https:")} />}
            </span>
            <span className="header-product-copy">
              <span className="header-product-name">{product.name}</span>
              {product.brand && <small>{product.brand.name}</small>}
            </span>
            {showPrice && <span className="header-product-price">{productPrice(product.price)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ProductNavigation({ catalogue, close }: { catalogue: Catalogue; close: () => void }) {
  return <>
    {catalogue.available && catalogue.products.length > 0
      ? <div className="header-product-scroll"><ProductLinks products={catalogue.products} close={close} /></div>
      : <p className="header-catalogue-message">{catalogue.available ? "No products are currently listed." : "Products are temporarily unavailable."}</p>}
    <Link href="/#products" className="header-view-products" onClick={close}>View All Products <ArrowRight size={15} aria-hidden /></Link>
  </>;
}

function useOutsideClose<T extends HTMLElement>(open: boolean, close: () => void) {
  const region = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (event.target instanceof Node && !region.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, close]);
  return region;
}

export function DesktopProducts({ catalogue }: { catalogue: Catalogue }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const region = useOutsideClose<HTMLLIElement>(open, () => setOpen(false));
  return (
    <li className="business-disclosure" ref={region}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          setOpen(false);
          button.current?.focus();
        }
      }}>
      <Link href="/#products" className="desktop-nav-link" onClick={() => setOpen(false)}>Products</Link>
      <IconButton label="Products submenu" className="business-toggle" ref={button} aria-expanded={open}
        aria-controls="desktop-product-links" onClick={() => setOpen(!open)}>
        <ChevronDown size={15} aria-hidden />
      </IconButton>
      <div id="desktop-product-links" className="header-product-panel" hidden={!open}>
        {open && <ProductNavigation catalogue={catalogue} close={() => setOpen(false)} />}
      </div>
    </li>
  );
}

export function HeaderProductSearch({ catalogue }: { catalogue: Catalogue }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [settledQuery, setSettledQuery] = useState("");
  const toggle = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const region = useOutsideClose<HTMLDivElement>(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setSettledQuery(query.trim().toLocaleLowerCase("en-IN")), 230);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  const loading = query.trim().toLocaleLowerCase("en-IN") !== settledQuery;
  const results = catalogue.available
    ? settledQuery
      ? catalogue.products.filter(product => [product.name, product.brand?.name, product.shortDescription]
        .some(value => value?.toLocaleLowerCase("en-IN").includes(settledQuery)))
      : catalogue.products.slice(0, 5)
    : [];

  function close(restoreFocus = false) {
    setOpen(false);
    setQuery("");
    setSettledQuery("");
    if (restoreFocus) toggle.current?.focus();
  }

  return (
    <div className="header-search" ref={region}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
      onKeyDown={event => {
        if (!open) return;
        if (event.key === "Escape") {
          event.preventDefault();
          close(true);
        }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(".header-product-list a"));
          const index = links.findIndex(link => link === document.activeElement);
          if (links.length && (index >= 0 || document.activeElement === input.current)) {
            event.preventDefault();
            if (event.key === "ArrowDown") (links[index + 1] ?? input.current)?.focus();
            else (index === -1 ? links.at(-1) : links[index - 1] ?? input.current)?.focus();
          }
        }
      }}>
      <IconButton label="Search products" className="header-search-toggle" ref={toggle}
        aria-expanded={open} aria-controls="header-product-search"
        onClick={() => { if (open) close(); else { setOpen(true); requestAnimationFrame(() => input.current?.focus()); } }}>
        <Search size={21} aria-hidden />
      </IconButton>
      <section id="header-product-search" className="header-search-panel" aria-label="Product search" hidden={!open}>
        {open && <>
          <label className="header-search-label" htmlFor="header-product-query">Search products</label>
          <div className="header-search-field">
            <Search size={18} aria-hidden />
            <input ref={input} id="header-product-query" type="search" autoComplete="off" maxLength={100} value={query}
              placeholder="Product or brand" onChange={event => setQuery(event.target.value)} />
            {query && <IconButton label="Clear search" onClick={() => { setQuery(""); setSettledQuery(""); input.current?.focus(); }}>
              <X size={16} aria-hidden />
            </IconButton>}
          </div>
          <p className="header-catalogue-message" role="status">
            {!catalogue.available ? "Product search is temporarily unavailable."
              : loading ? "Searching products…"
              : !results.length ? (settledQuery ? "No matching products." : "No products are currently listed.")
              : settledQuery ? `${results.length} ${results.length === 1 ? "product" : "products"} found` : "Available products"}
          </p>
          {!loading && results.length > 0 && <div className="header-product-scroll">
            <ProductLinks products={results} showPrice close={() => close()} />
          </div>}
        </>}
      </section>
    </div>
  );
}
