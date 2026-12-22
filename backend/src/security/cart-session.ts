import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { defaultBuyNowLifetimeHours, defaultCartLifetimeDays } from "@shared/cart";
import { defaultCheckoutDraftLifetimeHours } from "@shared/checkout";

const tokenPattern = /^[A-Za-z0-9_-]{32,128}$/;

export function cartLifetimeDays(): number {
  const raw = process.env.CART_SESSION_TTL_DAYS?.trim();
  if (!raw) return defaultCartLifetimeDays;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) return defaultCartLifetimeDays;
  return parsed;
}

export function cartLifetimeMs(): number {
  return cartLifetimeDays() * 24 * 60 * 60 * 1000;
}

export function buyNowLifetimeMs(): number {
  const raw = process.env.BUY_NOW_INTENT_TTL_HOURS?.trim();
  if (!raw) return defaultBuyNowLifetimeHours * 60 * 60 * 1000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 72) {
    return defaultBuyNowLifetimeHours * 60 * 60 * 1000;
  }
  return parsed * 60 * 60 * 1000;
}

export function checkoutDraftLifetimeMs(): number {
  const raw = process.env.CHECKOUT_DRAFT_TTL_HOURS?.trim();
  if (!raw) return defaultCheckoutDraftLifetimeHours * 60 * 60 * 1000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 72) {
    return defaultCheckoutDraftLifetimeHours * 60 * 60 * 1000;
  }
  return parsed * 60 * 60 * 1000;
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function readSessionTokenHeader(request: Request, headerName: string): string | null {
  const value = request.headers.get(headerName)?.trim();
  if (!value || !tokenPattern.test(value)) return null;
  return value;
}
