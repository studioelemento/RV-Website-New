import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";

export type OrderNotificationEventType =
  | "ORDER_CONFIRMED"
  | "ORDER_PROCESSING"
  | "ORDER_PACKED"
  | "ORDER_SHIPPED"
  | "ORDER_DELIVERED"
  | "ORDER_TRACKING_UPDATED"
  | "CANCELLATION_ACKNOWLEDGED"
  | "CANCELLATION_DECIDED"
  | "RETURN_ACKNOWLEDGED"
  | "RETURN_RESOLVED"
  | "REFUND_INITIATED"
  | "REFUND_COMPLETED"
  | "REFUND_FAILED";

type DbLike = PrismaClient | Prisma.TransactionClient;

/**
 * Records an idempotent transactional notification event into the NotificationEvent outbox.
 * Never sends live emails during Phase 9A (live delivery belongs to Phase 10) and stays
 * completely independent of optional marketing consent.
 */
export async function enqueueOrderNotificationEvent(
  params: {
    eventKey: string;
    eventType: OrderNotificationEventType;
    orderId: string;
    targetEmail: string | null;
    targetMobile: string | null;
    payload: Record<string, unknown>;
  },
  db: DbLike = getPrisma(),
): Promise<{ created: boolean; eventKey: string }> {
  const status = process.env.NODE_ENV === "production" ? "PENDING" : "SKIPPED_DEV";
  try {
    await db.notificationEvent.upsert({
      where: { eventKey: params.eventKey },
      create: {
        eventKey: params.eventKey,
        eventType: params.eventType,
        orderId: params.orderId,
        targetEmail: params.targetEmail,
        targetMobile: params.targetMobile,
        payloadJson: params.payload as Prisma.InputJsonValue,
        status,
        attempts: 0,
      },
      update: {},
    });
    return { created: true, eventKey: params.eventKey };
  } catch {
    return { created: false, eventKey: params.eventKey };
  }
}
