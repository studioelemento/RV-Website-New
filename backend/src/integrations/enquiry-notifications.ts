import "server-only";

// Infrastructure contract for an approved provider. Submission has no delivery dependency.
export interface EnquiryNotifications {
  notifyAdmin(enquiry: { reference: string }): Promise<void>;
  acknowledgeCustomer(enquiry: { reference: string; email: string }): Promise<void>;
}
