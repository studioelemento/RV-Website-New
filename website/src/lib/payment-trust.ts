import "server-only";

export type PaymentMethodKey = "upi" | "visa" | "mastercard" | "rupay" | "cards" | "netbanking" | "wallets";

export type PaymentTrustConfig = {
  enabled: boolean;
  isPreviewDemonstration: boolean;
  gateway: "razorpay";
  methods: PaymentMethodKey[];
};

const defaultMethods: PaymentMethodKey[] = ["upi", "visa", "mastercard", "rupay", "cards", "netbanking", "wallets"];
const validMethods = new Set<PaymentMethodKey>(defaultMethods);

function configuredMethods(): PaymentMethodKey[] {
  const raw = process.env.PAYMENT_TRUST_METHODS;
  if (!raw?.trim()) return defaultMethods;
  const parsed = raw
    .split(",")
    .map(item => item.trim().toLowerCase() as PaymentMethodKey)
    .filter(item => validMethods.has(item));
  return parsed.length > 0 ? Array.from(new Set(parsed)) : defaultMethods;
}

export function getPaymentTrustConfig(): PaymentTrustConfig {
  const razorpayVerified = process.env.RAZORPAY_INTEGRATION_VERIFIED === "true";
  const isPreviewContext = process.env.NODE_ENV === "development" || process.env.ENABLE_SITE_PREVIEW !== "false";
  const previewAllowed = process.env.ENABLE_PAYMENT_TRUST_PREVIEW !== "false";

  const enabled = razorpayVerified || (isPreviewContext && previewAllowed);

  return {
    enabled,
    isPreviewDemonstration: !razorpayVerified,
    gateway: "razorpay",
    methods: configuredMethods(),
  };
}
