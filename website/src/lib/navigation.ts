export const primaryLinks = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Our Businesses", href: "/businesses" },
  { label: "Products", href: "/#products" },
  { label: "Insights", href: "/insights" },
  { label: "Contact Us", href: "/contact" },
] as const;

export const businessLinks = [
  { label: "Industrial Fasteners & Bearings", href: "/businesses/industrial-fasteners-bearings" },
  { label: "Educational Toys", href: "/businesses/educational-toys" },
  { label: "FMCG & Health Essentials", href: "/businesses/fmcg-health-essentials" },
] as const;

export const policyLinks = [
  { label: "Shipping Policy", href: "/shipping-policy" },
  { label: "Return & Refund Policy", href: "/return-refund-policy" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
] as const;

export const trackOrder = { label: "Track Order", href: "/track-order" } as const;
