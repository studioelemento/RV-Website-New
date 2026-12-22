import type { IntegrationMode } from "./admin-integrations";

export type RazorpayCheckoutInitDto = {
  paymentAttemptId: string;
  orderReference: string;
  razorpayOrderId: string;
  keyId: string;
  amountPaise: number;
  currency: "INR";
  mode: IntegrationMode;
  customerPrefill: {
    name: string;
    email: string;
    contact: string;
  };
  reservationExpiresAt: string;
};

export type AdminPaymentTransactionDto = {
  id: string;
  orderId: string;
  orderReference: string;
  customerName: string;
  gateway: string;
  integrationMode: IntegrationMode | null;
  providerKeyIdHint: string | null;
  status: string;
  amountInr: string;
  currency: string;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  failureReason: string | null;
  stockDeductedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isPreviewFixtureOrder: boolean;
};

export type AdminWebhookEventDto = {
  id: string;
  provider: string;
  mode: IntegrationMode;
  eventId: string;
  eventType: string;
  signatureVerified: boolean;
  processingStatus: "RECEIVED" | "PROCESSED" | "IGNORED" | "FAILED" | "EXCEPTION";
  orderReference: string | null;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  gatewayRefundId: string | null;
  outcomeCode: string | null;
  errorMessage: string | null;
  receivedAt: string;
  processedAt: string | null;
};

export type AdminPaymentsOverviewDto = {
  integrationEnabled: boolean;
  activeMode: IntegrationMode;
  transactions: AdminPaymentTransactionDto[];
  webhooks: AdminWebhookEventDto[];
  summary: {
    totalAttempts: number;
    paidCount: number;
    failedCount: number;
    pendingCount: number;
    webhookProcessedCount: number;
    webhookExceptionCount: number;
  };
};
