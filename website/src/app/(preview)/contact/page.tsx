import type { Metadata } from "next";
import { ArrowUpRight, Clock3, Mail, MapPin, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import { businessEnquiryContexts } from "@shared/enquiries";
import { EnquiryForm } from "@/components/contact/enquiry-form";
import { Breadcrumbs } from "@/components/site/internal-page-hero";
import { Container, Section, SectionHeading } from "@/components/ui/layout";
import { contactDetails } from "@/content/contact";
import { enquiryPreviewEnabled } from "@/lib/enquiry-preview";
import { getCatalogue, isValidProductSlug } from "@/lib/catalogue";
import { requireSitePreview } from "@/lib/preview";
import { pageRobots } from "@/lib/seo";
import { getPublicWebsiteConfig, resolveSeoPageEntry } from "@/lib/website-config";
import "./contact.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await getPublicWebsiteConfig();
  const entry = resolveSeoPageEntry(cfg, "contact");
  return {
    title: entry?.seoTitle || `Contact Us | ${cfg.websiteDisplayName}`,
    description: entry?.metaDescription || "Contact RV Brothers Business Consortium for business enquiries, distribution, partnerships, and product support.",
    robots: pageRobots(entry?.noIndex),
  };
}

export default async function ContactPage({ searchParams }: {
  searchParams: Promise<{ business?: string | string[]; product?: string | string[] }>;
}) {
  await requireSitePreview();
  if (!enquiryPreviewEnabled()) notFound();
  const [{ business, product }, cfg] = await Promise.all([searchParams, getPublicWebsiteConfig()]);
  const context = typeof business === "string"
    ? businessEnquiryContexts.find(({ slug }) => slug === business)
    : undefined;

  let matchedProduct: { slug: string; name: string } | undefined;
  if (!context && typeof product === "string" && isValidProductSlug(product)) {
    const catalogue = await getCatalogue();
    if (catalogue.available) {
      const found = catalogue.products.find((item) => item.slug === product);
      if (found) matchedProduct = { slug: found.slug, name: found.name };
    }
  }

  const initialCategory = matchedProduct
    ? "PRODUCT_ORDER_SUPPORT"
    : (context?.category ?? "GENERAL");
  const initialSourcePage = matchedProduct
    ? `/shop/${matchedProduct.slug}`
    : context
      ? `/businesses/${context.slug}`
      : "/contact";
  const formKey = matchedProduct ? `product-${matchedProduct.slug}` : (context?.slug ?? "general");

  const address = cfg.registeredAddress || cfg.businessAddress || contactDetails.location;
  const phoneLabel = cfg.phonePrimary || contactDetails.phone.label;
  const phoneHref = `tel:${phoneLabel.replace(/[^+\d]/g, "")}`;
  const email = cfg.businessEmail || contactDetails.email;
  const hours = cfg.businessHours || contactDetails.hours;
  const socials = cfg.socialLinks?.length ? cfg.socialLinks : [{ platform: "LinkedIn", label: cfg.companyDisplayName, url: contactDetails.linkedin }];

  return <>
    <section className="contact-hero" aria-labelledby="contact-title">
      <Container>
        <Breadcrumbs current="Contact Us" />
        <div className="contact-hero-copy">
          <SectionHeading as="h1" size="page" id="contact-title">Let’s start a conversation.</SectionHeading>
          <p>For supply enquiries, distribution opportunities or help with a product or order, tell us what you need.</p>
        </div>
      </Container>
    </section>
    <Section aria-label="Contact and enquiries">
      <Container className="contact-layout">
        <div className="contact-information">
          <SectionHeading size="subheading">Contact information</SectionHeading>
          <address>
            <dl className="contact-methods">
              <div><dt><MapPin size={17} aria-hidden />Location</dt><dd>{address}</dd></div>
              <div><dt><Phone size={17} aria-hidden />Phone</dt><dd><a href={phoneHref} className="rv-text-link">{phoneLabel}</a></dd></div>
              {cfg.whatsappNumber ? (
                <div><dt><Phone size={17} aria-hidden />WhatsApp</dt><dd><a href={`https://wa.me/${cfg.whatsappNumber.replace(/[^\d]/g, "")}${cfg.whatsappMessage ? `?text=${encodeURIComponent(cfg.whatsappMessage)}` : ""}`} rel="noopener noreferrer" target="_blank" className="rv-text-link">{cfg.whatsappNumber}</a></dd></div>
              ) : null}
              <div><dt><Mail size={17} aria-hidden />Email</dt><dd><a href={`mailto:${email}`} className="rv-text-link">{email}</a></dd></div>
              <div><dt><Clock3 size={17} aria-hidden />Business hours</dt><dd>{hours}</dd></div>
              {cfg.googleMapsUrl ? (
                <div><dt><MapPin size={17} aria-hidden />Map</dt><dd><a href={cfg.googleMapsUrl} rel="noopener noreferrer" target="_blank" className="rv-text-link">Open in Google Maps</a></dd></div>
              ) : null}
              {socials.map((s) => (
                <div key={s.url}><dt><ArrowUpRight size={17} aria-hidden />{s.platform}</dt><dd><a href={s.url} rel="noopener noreferrer" target="_blank" className="rv-text-link">{s.label}</a></dd></div>
              ))}
            </dl>
          </address>
        </div>
        <div className="contact-form-pane">
          <SectionHeading size="subheading">Send an enquiry</SectionHeading>
          <p>
            {matchedProduct
              ? `Enquiring about ${matchedProduct.name}. All fields are required unless marked optional.`
              : "All fields are required unless marked optional."}
          </p>
          <EnquiryForm
            key={formKey}
            category={initialCategory}
            sourcePage={initialSourcePage}
            defaultSubject={matchedProduct ? `Product enquiry: ${matchedProduct.name}` : ""}
          />
        </div>
      </Container>
    </Section>
  </>;
}
