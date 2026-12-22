import "server-only";
import {
  addBusinessDaysWithCalendar,
  BUSINESS_TIMEZONE,
  DEFAULT_WORKDAYS_MASK,
  type BusinessCalendarSettingsDto,
  type BusinessHolidayDto,
} from "@shared/admin-phase9b";
import type { AdminProfileDto } from "@shared/admin";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(val: string): boolean {
  if (!DATE_RE.test(val)) return false;
  const dt = new Date(`${val}T00:00:00.000Z`);
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === val;
}

export async function getActiveCalendarConfig(db: PrismaClient = getPrisma()): Promise<{
  timezone: string;
  workdaysMask: number;
  dispatchMinBusinessDays: number;
  dispatchMaxBusinessDays: number;
  refundInitiationBusinessDays: number;
  holidayDates: Set<string>;
}> {
  const [settings, holidays] = await Promise.all([
    db.businessCalendarSettings.findUnique({ where: { id: "default" } }),
    db.businessHoliday.findMany({ where: { isActive: true }, select: { holidayDate: true } }),
  ]);
  return {
    timezone: settings?.timezone || BUSINESS_TIMEZONE,
    workdaysMask: settings?.workdaysMask ?? DEFAULT_WORKDAYS_MASK,
    dispatchMinBusinessDays: settings?.dispatchMinBusinessDays ?? 1,
    dispatchMaxBusinessDays: settings?.dispatchMaxBusinessDays ?? 2,
    refundInitiationBusinessDays: settings?.refundInitiationBusinessDays ?? 5,
    holidayDates: new Set(holidays.map((h) => h.holidayDate)),
  };
}

export async function computeRefundInitiationDeadline(
  approvedAt: Date,
  db: PrismaClient = getPrisma(),
): Promise<Date> {
  const cfg = await getActiveCalendarConfig(db);
  return addBusinessDaysWithCalendar(approvedAt, cfg.refundInitiationBusinessDays, cfg);
}

export async function computeDispatchDeadlineWindow(
  paidAt: Date,
  db: PrismaClient = getPrisma(),
): Promise<{ earliestAt: Date; latestAt: Date }> {
  const cfg = await getActiveCalendarConfig(db);
  return {
    earliestAt: addBusinessDaysWithCalendar(paidAt, cfg.dispatchMinBusinessDays, cfg),
    latestAt: addBusinessDaysWithCalendar(paidAt, cfg.dispatchMaxBusinessDays, cfg),
  };
}

export async function getBusinessCalendarSettingsDto(
  db: PrismaClient = getPrisma(),
): Promise<BusinessCalendarSettingsDto> {
  const [settings, holidays] = await Promise.all([
    db.businessCalendarSettings.findUnique({ where: { id: "default" } }),
    db.businessHoliday.findMany({ orderBy: { holidayDate: "asc" } }),
  ]);
  return {
    timezone: settings?.timezone || BUSINESS_TIMEZONE,
    workdaysMask: settings?.workdaysMask ?? DEFAULT_WORKDAYS_MASK,
    dispatchMinBusinessDays: settings?.dispatchMinBusinessDays ?? 1,
    dispatchMaxBusinessDays: settings?.dispatchMaxBusinessDays ?? 2,
    refundInitiationBusinessDays: settings?.refundInitiationBusinessDays ?? 5,
    updatedByEmail: settings?.updatedByEmail ?? null,
    updatedAt: (settings?.updatedAt ?? new Date(0)).toISOString(),
    holidays: holidays.map(
      (h): BusinessHolidayDto => ({
        id: h.id,
        holidayDate: h.holidayDate,
        name: h.name,
        isActive: h.isActive,
        notes: h.notes,
        createdAt: h.createdAt.toISOString(),
      }),
    ),
  };
}

export async function updateBusinessCalendarSettings(
  input: {
    workdaysMask: number;
    dispatchMinBusinessDays: number;
    dispatchMaxBusinessDays: number;
    refundInitiationBusinessDays: number;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; settings: BusinessCalendarSettingsDto } | ServiceError> {
  if (!Number.isInteger(input.workdaysMask) || input.workdaysMask < 1 || input.workdaysMask > 127) {
    return { ok: false, status: 422, code: "INVALID_WORKDAYS_MASK", message: "Select at least one business day." };
  }
  if (
    !Number.isInteger(input.dispatchMinBusinessDays) ||
    !Number.isInteger(input.dispatchMaxBusinessDays) ||
    input.dispatchMinBusinessDays < 0 ||
    input.dispatchMaxBusinessDays < input.dispatchMinBusinessDays ||
    input.dispatchMaxBusinessDays > 30
  ) {
    return { ok: false, status: 422, code: "INVALID_DISPATCH_DAYS", message: "Dispatch business-day bounds are invalid." };
  }
  if (!Number.isInteger(input.refundInitiationBusinessDays) || input.refundInitiationBusinessDays < 1 || input.refundInitiationBusinessDays > 30) {
    return { ok: false, status: 422, code: "INVALID_REFUND_DAYS", message: "Refund initiation deadline must be between 1 and 30 business days." };
  }

  await db.businessCalendarSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      timezone: BUSINESS_TIMEZONE,
      workdaysMask: input.workdaysMask,
      dispatchMinBusinessDays: input.dispatchMinBusinessDays,
      dispatchMaxBusinessDays: input.dispatchMaxBusinessDays,
      refundInitiationBusinessDays: input.refundInitiationBusinessDays,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      workdaysMask: input.workdaysMask,
      dispatchMinBusinessDays: input.dispatchMinBusinessDays,
      dispatchMaxBusinessDays: input.dispatchMaxBusinessDays,
      refundInitiationBusinessDays: input.refundInitiationBusinessDays,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "BUSINESS_CALENDAR_UPDATED",
      targetType: "BusinessCalendarSettings",
      targetRef: "default",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: input,
    },
    db,
  );

  return { ok: true, settings: await getBusinessCalendarSettingsDto(db) };
}

export async function addBusinessHoliday(
  input: { holidayDate: string; name: string; notes?: string | null },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; settings: BusinessCalendarSettingsDto } | ServiceError> {
  const dateStr = input.holidayDate?.trim() ?? "";
  const name = input.name?.trim() ?? "";
  if (!isValidIsoDate(dateStr)) {
    return { ok: false, status: 422, code: "INVALID_DATE", message: "Holiday date must be a valid YYYY-MM-DD date." };
  }
  if (name.length < 2 || name.length > 120) {
    return { ok: false, status: 422, code: "INVALID_NAME", message: "Holiday name must be 2–120 characters." };
  }

  const existing = await db.businessHoliday.findUnique({ where: { holidayDate: dateStr } });
  if (existing) {
    return { ok: false, status: 409, code: "DUPLICATE_HOLIDAY", message: `A holiday already exists for ${dateStr}.` };
  }

  const row = await db.businessHoliday.create({
    data: {
      holidayDate: dateStr,
      name,
      isActive: true,
      notes: input.notes?.trim()?.slice(0, 300) || null,
      createdByAdminId: actor.admin.id,
      createdByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "BUSINESS_HOLIDAY_ADDED",
      targetType: "BusinessHoliday",
      targetRef: row.holidayDate,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { name: row.name },
    },
    db,
  );

  return { ok: true, settings: await getBusinessCalendarSettingsDto(db) };
}

export async function toggleBusinessHoliday(
  holidayId: string,
  isActive: boolean,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; settings: BusinessCalendarSettingsDto } | ServiceError> {
  const existing = await db.businessHoliday.findUnique({ where: { id: holidayId } });
  if (!existing) {
    return { ok: false, status: 404, code: "HOLIDAY_NOT_FOUND", message: "Holiday not found." };
  }
  await db.businessHoliday.update({ where: { id: holidayId }, data: { isActive } });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "BUSINESS_HOLIDAY_UPDATED",
      targetType: "BusinessHoliday",
      targetRef: existing.holidayDate,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { isActive },
    },
    db,
  );

  return { ok: true, settings: await getBusinessCalendarSettingsDto(db) };
}

export async function deleteBusinessHoliday(
  holidayId: string,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; settings: BusinessCalendarSettingsDto } | ServiceError> {
  const existing = await db.businessHoliday.findUnique({ where: { id: holidayId } });
  if (!existing) {
    return { ok: false, status: 404, code: "HOLIDAY_NOT_FOUND", message: "Holiday not found." };
  }
  await db.businessHoliday.delete({ where: { id: holidayId } });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "BUSINESS_HOLIDAY_DELETED",
      targetType: "BusinessHoliday",
      targetRef: existing.holidayDate,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { name: existing.name },
    },
    db,
  );

  return { ok: true, settings: await getBusinessCalendarSettingsDto(db) };
}
