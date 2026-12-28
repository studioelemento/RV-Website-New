// Production access is explicit. Development and restricted preview keep their own gates.
export function publicSiteEnabled(): boolean {
  return process.env.NODE_ENV === "production" && process.env.ENABLE_PUBLIC_SITE === "true";
}

export function commerceEnabled(): boolean {
  return publicSiteEnabled() && process.env.ENABLE_COMMERCE === "true";
}

export function productionAdminEnabled(): boolean {
  return process.env.NODE_ENV === "production" && process.env.ENABLE_ADMIN === "true";
}
