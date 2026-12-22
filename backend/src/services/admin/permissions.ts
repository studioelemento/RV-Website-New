import "server-only";
import {
  adminPermissionCatalogue,
  type AdminPermissionKey,
  type AdminProfileDto,
} from "@shared/admin";
import { getPrisma } from "@/db/client";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

export type RbacDb =
  | Pick<
      PrismaClient,
      "adminPermission" | "adminRole" | "adminRolePermission" | "adminUser"
    >
  | Prisma.TransactionClient;

const validPermissionSet = new Set<string>(adminPermissionCatalogue.map((p) => p.key));

export async function seedRbacCatalogue(db: RbacDb = getPrisma()): Promise<void> {
  const permissionIds: string[] = [];
  for (const perm of adminPermissionCatalogue) {
    const upserted = await db.adminPermission.upsert({
      where: { key: perm.key },
      create: {
        key: perm.key,
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
      update: {
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
      select: { id: true },
    });
    permissionIds.push(upserted.id);
  }

  const superAdmin = await db.adminRole.upsert({
    where: { key: "SUPER_ADMIN" },
    create: {
      key: "SUPER_ADMIN",
      name: "Super Administrator",
      description: "Full administrative access across all RV Brothers modules and security settings.",
      isSystem: true,
    },
    update: {
      name: "Super Administrator",
    },
    select: { id: true },
  });

  await db.adminRolePermission.createMany({
    data: permissionIds.map((permissionId) => ({
      roleId: superAdmin.id,
      permissionId,
    })),
    skipDuplicates: true,
  });
}

export async function loadAdminProfile(
  adminUserId: string,
  db: Pick<PrismaClient, "adminUser"> | Prisma.TransactionClient = getPrisma(),
): Promise<AdminProfileDto | null> {
  const user = await db.adminUser.findUnique({
    where: { id: adminUserId },
    select: {
      id: true,
      email: true,
      fullName: true,
      status: true,
      mfaEnabled: true,
      mfaEnrolledAt: true,
      lastLoginAt: true,
      roles: {
        select: {
          role: {
            select: {
              key: true,
              name: true,
              permissions: {
                select: {
                  permission: { select: { key: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!user) return null;

  const permSet = new Set<AdminPermissionKey>();
  const roles = user.roles.map(({ role }) => {
    for (const rp of role.permissions) {
      if (validPermissionSet.has(rp.permission.key)) {
        permSet.add(rp.permission.key as AdminPermissionKey);
      }
    }
    return { key: role.key, name: role.name };
  });

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
    mfaEnabled: user.mfaEnabled,
    mfaEnrolledAt: user.mfaEnrolledAt ? user.mfaEnrolledAt.toISOString() : null,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    roles,
    permissions: Array.from(permSet).sort(),
  };
}

export function hasAdminPermission(
  profile: AdminProfileDto,
  permission: AdminPermissionKey,
): boolean {
  return profile.permissions.includes(permission);
}
