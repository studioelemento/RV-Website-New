// Public site features are on by default. Set ENABLE_PUBLIC_SITE=false only to
// temporarily block public writes (reviews, enquiries, etc.). Commerce and admin
// keep their own explicit switches.
export function publicSiteEnabled(): boolean {
  return process.env.ENABLE_PUBLIC_SITE !== "false";
}

export function commerceEnabled(): boolean {
  return publicSiteEnabled() && process.env.ENABLE_COMMERCE === "true";
}

export function productionAdminEnabled(): boolean {
  return process.env.NODE_ENV === "production" && process.env.ENABLE_ADMIN === "true";
}
