import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Clock3, Mail, MapPin, Phone } from "lucide-react";
import type { PublicWebsiteSettingsDto } from "@shared/website-settings";
import { CookiePreferencesButton } from "@/components/privacy/cookie-consent";
import { Container } from "@/components/ui/layout";
import { businessLinks, policyLinks, primaryLinks, trackOrder } from "@/lib/navigation";

export function SiteFooter({ siteConfig }: { siteConfig?: PublicWebsiteSettingsDto }) {
  const logoSrc = siteConfig?.branding.footerLogoUrl || "/brand/rv-brothers-logo-white.png";
  const logoAlt = siteConfig?.branding.footerLogoAlt || "";
  const summary =
    siteConfig?.footer.summary ||
    "RV Brothers Business Consortium supplies fasteners, bearings and educational toys, and offers consumer goods and health essentials.";
  const copyright = siteConfig?.footer.copyrightText || "RV Brothers Business Consortium";
  const address = siteConfig?.registeredAddress || siteConfig?.businessAddress || "Karakkamandapam, Trivandrum, Kerala";
  const phone = siteConfig?.phonePrimary || "+91 89217 67274";
  const email = siteConfig?.businessEmail || "services.rvgroup@gmail.com";
  const hours = siteConfig?.businessHours || "Mon–Sat, 9 am–7 pm";
  const socials = siteConfig?.socialLinks?.length
    ? siteConfig.socialLinks
    : [{ platform: "LinkedIn", label: "LinkedIn", url: "https://in.linkedin.com/company/rvbrothersgroup" }];
  const policies = siteConfig?.footer.policyLinks?.length
    ? siteConfig.footer.policyLinks
    : policyLinks.map((l) => ({ label: l.label, href: l.href }));
  const companyCol = siteConfig?.footer.columns?.[0]?.links?.length
    ? siteConfig.footer.columns[0].links
    : [...primaryLinks, trackOrder].map((l) => ({ label: l.label, href: l.href }));
  const bizCol = siteConfig?.footer.columns?.[1]?.links?.length
    ? siteConfig.footer.columns[1].links
    : businessLinks.map((l) => ({ label: l.label, href: l.href }));

  return (
    <footer className="site-footer">
      <Container>
        <div className="footer-masthead" aria-hidden="true">RV Brothers<span>Business Consortium</span></div>
        <div className="footer-grid">
          <div className="footer-brand">
            <Link href="/" aria-label={`${siteConfig?.websiteDisplayName ?? "RV Brothers Business Consortium"} home`} className="brand-link">
              <Image
                src={logoSrc}
                alt={logoAlt}
                width={969}
                height={229}
                sizes="(min-width: 80rem) 204px, (min-width: 60rem) 16vw, 152px"
                className="brand-image footer-logo"
                unoptimized={logoSrc.startsWith("/media/") || logoSrc.startsWith("https:")}
              />
            </Link>
            <p>{summary}</p>
          </div>

          <nav aria-labelledby="footer-company">
            <h2 id="footer-company">{siteConfig?.footer.columns?.[0]?.heading || "Company"}</h2>
            <ul>
              {companyCol.map(({ href, label }) => (
                <li key={href}><Link href={href}>{label}</Link></li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-businesses">
            <h2 id="footer-businesses">{siteConfig?.footer.columns?.[1]?.heading || "Our Businesses"}</h2>
            <ul>
              {bizCol.map(({ href, label }) => <li key={href}><Link href={href}>{label}</Link></li>)}
            </ul>
          </nav>

          <div>
            <h2>Contact</h2>
            <address>
              <ul className="footer-contact">
                <li><MapPin aria-hidden="true" size={17} /><span>{address}</span></li>
                <li><Phone aria-hidden="true" size={17} /><a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a></li>
                <li><Mail aria-hidden="true" size={17} /><a href={`mailto:${email}`}>{email}</a></li>
                <li><Clock3 aria-hidden="true" size={17} /><span>{hours}</span></li>
              </ul>
            </address>
            {socials.map((s) => (
              <a key={s.url} className="footer-social" href={s.url} rel="noopener noreferrer" target="_blank">
                {s.label} <ArrowUpRight aria-hidden="true" size={15} />
              </a>
            ))}
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} {copyright}</p>
          <nav aria-label="Policies">
            <ul>
              {policies.map(({ href, label }) => <li key={href}><Link href={href}>{label}</Link></li>)}
              <li><CookiePreferencesButton /></li>
            </ul>
          </nav>
        </div>
      </Container>
    </footer>
  );
}
