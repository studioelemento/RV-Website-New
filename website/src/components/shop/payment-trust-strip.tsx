import Image from "next/image";
import { CreditCard, Landmark, Lock, ShieldCheck, Wallet } from "lucide-react";
import type { PaymentMethodKey, PaymentTrustConfig } from "@/lib/payment-trust";
import "./payment-trust-strip.css";

const brandMarks: Record<"upi" | "visa" | "mastercard" | "rupay", { src: string; alt: string; width: number; height: number; kind: string }> = {
  upi: { src: "/payments/upi.svg", alt: "UPI", width: 46, height: 16, kind: "upi" },
  visa: { src: "/payments/visa.svg", alt: "Visa", width: 38, height: 13, kind: "visa" },
  mastercard: { src: "/payments/mastercard.svg", alt: "Mastercard", width: 24, height: 19, kind: "mastercard" },
  rupay: { src: "/payments/rupay.svg", alt: "RuPay", width: 48, height: 14, kind: "rupay" },
};

const channelMethods: { key: Extract<PaymentMethodKey, "cards" | "netbanking" | "wallets">; label: string; Icon: typeof CreditCard }[] = [
  { key: "cards", label: "Cards", Icon: CreditCard },
  { key: "netbanking", label: "Net Banking", Icon: Landmark },
  { key: "wallets", label: "Wallets", Icon: Wallet },
];

export function PaymentTrustStrip({ config, className = "" }: { config: PaymentTrustConfig; className?: string }) {
  if (!config.enabled) return null;

  const activeBrands = (["upi", "visa", "mastercard", "rupay"] as const).filter(key => config.methods.includes(key));
  const hasCardBrands = activeBrands.some(key => key === "visa" || key === "mastercard" || key === "rupay");
  const activeChannels = channelMethods.filter((item) => {
    if (!config.methods.includes(item.key)) return false;
    // Avoid duplicate "Cards" label when specific card network marks are already displayed.
    if (item.key === "cards" && hasCardBrands) return false;
    return true;
  });

  return (
    <aside className={`payment-trust-strip ${className}`} aria-label="Payment security information">
      <div className="payment-trust-header">
        <span className="payment-trust-badge">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Secured by Razorpay</span>
        </span>
        <Image
          src="/payments/razorpay.svg"
          alt="Razorpay"
          width={86}
          height={19}
          className="payment-trust-gateway-logo"
        />
      </div>

      {(activeBrands.length > 0 || activeChannels.length > 0) && (
        <ul className="payment-trust-methods" role="list" aria-label="Configured payment methods">
          {activeBrands.map((key) => {
            const mark = brandMarks[key];
            return (
              <li key={key} className={`payment-trust-logo payment-trust-logo--${mark.kind}`}>
                <Image src={mark.src} alt={mark.alt} width={mark.width} height={mark.height} />
              </li>
            );
          })}
          {activeChannels.map(({ key, label, Icon }) => (
            <li key={key} className="payment-trust-channel">
              <Icon size={13} aria-hidden="true" />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      )}

      {config.isPreviewDemonstration && (
        <p className="payment-trust-preview-note">
          <Lock size={12} aria-hidden="true" />
          <span>Preview display — online checkout activates after commercial &amp; Razorpay setup.</span>
        </p>
      )}
    </aside>
  );
}
