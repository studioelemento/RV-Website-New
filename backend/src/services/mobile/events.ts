import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { MobileSection } from "@shared/mobile-admin";

export async function recordMobileEvent(db: PrismaClient | Prisma.TransactionClient, kind: MobileSection, recordId: string, eventKey: string) {
  await db.adminMobileEvent.upsert({ where: { eventKey }, create: { eventKey, kind, recordId }, update: {} });
}
