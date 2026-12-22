import "server-only";
import {
  adminSecurityDefaults,
  normalizeAdminEmail,
  validateAdminPasswordStrength,
  type AdminAccountStatusType,
  type AdminProfileDto,
} from "@shared/admin";
import { getPrisma } from "@/db/client";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  generateOpaqueAdminToken,
  hashAdminPassword,
  hashAdminToken,
} from "@/security/admin-crypto";
import { recordAdminAuditEvent } from "./audit";
import { loadAdminProfile, seedRbacCatalogue } from "./permissions";

export async function provisionAdminAccount(
  input: {
    email: string;
    fullName: string;
    password: string | null;
    roleKeys: string[];
    activateImmediately: boolean;
    isPreviewFixture?: boolean;
    actorId?: string | null;
    correlationId?: string | null;
  },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{
  admin: AdminProfileDto;
  activationToken: string | null;
}> {
  const email = normalizeAdminEmail(input.email);
  const fullName = input.fullName.trim();
  if (!email || !email.includes("@") || fullName.length < 2) {
    throw new Error("INVALID_ADMIN_ACCOUNT_INPUT");
  }
  if (input.password !== null) {
    const err = validateAdminPasswordStrength(input.password);
    if (err) throw new Error(`WEAK_PASSWORD:${err}`);
  }

  const passwordHash = input.password !== null ? await hashAdminPassword(input.password) : null;
  const activationToken = !input.activateImmediately ? generateOpaqueAdminToken() : null;

  return db.$transaction(async (tx) => {
    await seedRbacCatalogue(tx);

    const existing = await tx.adminUser.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new Error("DUPLICATE_ADMIN_EMAIL");
    }

    const roles = await tx.adminRole.findMany({
      where: { key: { in: input.roleKeys } },
      select: { id: true, key: true },
    });
    if (roles.length === 0) {
      throw new Error("INVALID_ADMIN_ROLES");
    }

    const created = await tx.adminUser.create({
      data: {
        email,
        fullName,
        status: input.activateImmediately ? "ACTIVE" : "PENDING_ACTIVATION",
        emailVerifiedAt: input.activateImmediately ? now : null,
        passwordHash,
        passwordChangedAt: passwordHash ? now : null,
        mfaEnabled: false,
        isPreviewFixture: Boolean(input.isPreviewFixture),
        roles: {
          create: roles.map((role) => ({
            roleId: role.id,
            assignedById: input.actorId ?? null,
          })),
        },
      },
      select: { id: true },
    });

    if (activationToken) {
      const expiresAt = new Date(
        now.getTime() + adminSecurityDefaults.activationTokenHours * 60 * 60_000,
      );
      await tx.adminActionToken.create({
        data: {
          adminUserId: created.id,
          purpose: "ACCOUNT_ACTIVATION",
          tokenHash: hashAdminToken(activationToken),
          expiresAt,
        },
      });
    }

    await recordAdminAuditEvent(
      {
        adminUserId: input.actorId ?? created.id,
        actorEmail: email,
        eventType: "ADMIN_ACCOUNT_PROVISIONED",
        targetType: "AdminUser",
        targetRef: created.id,
        outcome: "SUCCESS",
        correlationId: input.correlationId ?? null,
        metadata: { roleKeys: roles.map((r) => r.key), activateImmediately: input.activateImmediately },
      },
      tx,
    );

    const profile = await loadAdminProfile(created.id, tx);
    if (!profile) throw new Error("ADMIN_PROFILE_MISSING");
    return { admin: profile, activationToken };
  });
}

async function countOtherActiveSuperAdmins(
  excludeAdminId: string,
  db: Pick<PrismaClient, "adminUser">,
): Promise<number> {
  return db.adminUser.count({
    where: {
      id: { not: excludeAdminId },
      status: "ACTIVE",
      roles: { some: { role: { key: "SUPER_ADMIN" } } },
    },
  });
}

export async function updateAdminAccountStatus(
  targetAdminId: string,
  newStatus: AdminAccountStatusType,
  actorId: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<AdminProfileDto> {
  return db.$transaction(async (tx) => {
    const target = await tx.adminUser.findUnique({
      where: { id: targetAdminId },
      include: { roles: { include: { role: true } } },
    });
    if (!target) throw new Error("ADMIN_NOT_FOUND");

    const isSuperAdmin = target.roles.some((r) => r.role.key === "SUPER_ADMIN");
    if (isSuperAdmin && newStatus !== "ACTIVE") {
      const others = await countOtherActiveSuperAdmins(targetAdminId, tx);
      if (others === 0) {
        throw new Error("CANNOT_DISABLE_FINAL_SUPER_ADMIN");
      }
    }

    await tx.adminUser.update({
      where: { id: targetAdminId },
      data: { status: newStatus },
    });

    if (newStatus !== "ACTIVE") {
      await tx.adminSession.updateMany({
        where: { adminUserId: targetAdminId, revokedAt: null },
        data: { revokedAt: now, revocationReason: `ACCOUNT_STATUS_${newStatus}` },
      });
    }

    await recordAdminAuditEvent(
      {
        adminUserId: actorId,
        eventType: "ADMIN_ACCOUNT_STATUS_CHANGED",
        targetType: "AdminUser",
        targetRef: targetAdminId,
        outcome: "SUCCESS",
        correlationId,
        metadata: { previousStatus: target.status, newStatus },
      },
      tx,
    );

    const updated = await loadAdminProfile(targetAdminId, tx);
    if (!updated) throw new Error("ADMIN_NOT_FOUND");
    return updated;
  });
}

export async function assignAdminAccountRoles(
  targetAdminId: string,
  roleKeys: string[],
  actorId: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
): Promise<AdminProfileDto> {
  return db.$transaction(async (tx) => {
    const target = await tx.adminUser.findUnique({
      where: { id: targetAdminId },
      include: { roles: { include: { role: true } } },
    });
    if (!target) throw new Error("ADMIN_NOT_FOUND");

    const roles = await tx.adminRole.findMany({
      where: { key: { in: roleKeys } },
      select: { id: true, key: true },
    });
    if (roles.length === 0) throw new Error("INVALID_ADMIN_ROLES");

    const wasSuper = target.roles.some((r) => r.role.key === "SUPER_ADMIN");
    const willBeSuper = roles.some((r) => r.key === "SUPER_ADMIN");
    if (wasSuper && !willBeSuper) {
      const others = await countOtherActiveSuperAdmins(targetAdminId, tx);
      if (others === 0) {
        throw new Error("CANNOT_REMOVE_FINAL_SUPER_ADMIN");
      }
    }

    await tx.adminUserRole.deleteMany({ where: { adminUserId: targetAdminId } });
    await tx.adminUserRole.createMany({
      data: roles.map((r) => ({
        adminUserId: targetAdminId,
        roleId: r.id,
        assignedById: actorId,
      })),
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actorId,
        eventType: "ADMIN_ROLES_UPDATED",
        targetType: "AdminUser",
        targetRef: targetAdminId,
        outcome: "SUCCESS",
        correlationId,
        metadata: { roleKeys: roles.map((r) => r.key) },
      },
      tx,
    );

    const updated = await loadAdminProfile(targetAdminId, tx);
    if (!updated) throw new Error("ADMIN_NOT_FOUND");
    return updated;
  });
}

export async function revokeTargetAdminSessions(
  targetAdminId: string,
  reason: string,
  actorId: string,
  correlationId: string | null,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<number> {
  return db.$transaction(async (tx) => {
    const res = await tx.adminSession.updateMany({
      where: { adminUserId: targetAdminId, revokedAt: null },
      data: { revokedAt: now, revocationReason: reason.slice(0, 120) },
    });
    await recordAdminAuditEvent(
      {
        adminUserId: actorId,
        eventType: "ADMIN_SESSIONS_REVOKED",
        targetType: "AdminUser",
        targetRef: targetAdminId,
        outcome: "SUCCESS",
        correlationId,
        metadata: { revokedCount: res.count, reason },
      },
      tx,
    );
    return res.count;
  });
}
