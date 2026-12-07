import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { adminUsers, rolePermissions, roles } from "@/db/schema";
import { hashPassword } from "@/lib/crypto";
import {
  assertRoleCode,
  assertSystemRolePermissionSafety,
  validatePermissionKeys,
  type PermissionKey,
} from "@/lib/rbac";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export interface RoleSummaryView {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: PermissionKey[];
  userCount: number;
}

export interface UserAccountSummaryView {
  id: number;
  username: string;
  displayName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export async function listRolesWithPermissions(): Promise<RoleSummaryView[]> {
  const rows = await db.query.roles.findMany({
    with: {
      permissions: true,
      users: {
        columns: { id: true },
      },
    },
    orderBy: [asc(roles.id)],
  });

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissions: row.permissions.map(
      (item) => item.permissionKey as PermissionKey
    ),
    userCount: row.users.length,
  }));
}

export async function createRoleWithPermissions(input: {
  code: unknown;
  name: unknown;
  description?: unknown;
  permissions: unknown;
}): Promise<number> {
  const code = assertRoleCode(input.code);
  const name = assertNonEmpty(input.name, "Nama role");
  const description =
    typeof input.description === "string" && input.description.trim().length > 0
      ? input.description.trim()
      : null;
  const permissions = validatePermissionKeys(input.permissions);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(roles)
      .values({
        code,
        name,
        description,
        isSystem: false,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    if (permissions.length > 0) {
      await tx.insert(rolePermissions).values(
        permissions.map((perm) => ({
          roleId: inserted.id,
          permissionKey: perm,
        }))
      );
    }
    return inserted.id;
  });
}

export async function updateRoleWithPermissions(input: {
  id: unknown;
  name: unknown;
  description?: unknown;
  permissions: unknown;
}): Promise<void> {
  const id = assertPositiveInt(input.id, "ID role");
  const name = assertNonEmpty(input.name, "Nama role");
  const description =
    typeof input.description === "string" && input.description.trim().length > 0
      ? input.description.trim()
      : null;
  const permissions = validatePermissionKeys(input.permissions);

  const [existing] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Role tidak ditemukan.");
  }

  assertSystemRolePermissionSafety(existing.code, permissions);

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(roles)
      .set({
        name,
        description,
        updatedAt: now,
      })
      .where(eq(roles.id, id));

    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, id));
    if (permissions.length > 0) {
      await tx.insert(rolePermissions).values(
        permissions.map((perm) => ({
          roleId: id,
          permissionKey: perm,
        }))
      );
    }
  });
}

export async function deleteCustomRole(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID role");
  const [existing] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Role tidak ditemukan.");
  }
  if (existing.isSystem || existing.code === "admin") {
    throw new Error("Role sistem admin tidak dapat dihapus.");
  }

  const [assignedUser] = await db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(eq(adminUsers.roleId, id))
    .limit(1);

  if (assignedUser) {
    throw new Error(
      "Role masih dipakai oleh akun pengguna. Pindahkan pengguna ke role lain terlebih dahulu."
    );
  }

  await db.delete(roles).where(eq(roles.id, id));
}

export async function listUsersWithRoles(): Promise<UserAccountSummaryView[]> {
  const rows = await db.query.adminUsers.findMany({
    with: {
      role: true,
    },
    orderBy: [asc(adminUsers.id)],
  });

  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    roleId: row.roleId,
    roleCode: row.role.code,
    roleName: row.role.name,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

function assertValidUsername(raw: unknown): string {
  const username = assertNonEmpty(raw, "Username").toLowerCase();
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
    throw new Error(
      "Username hanya boleh huruf kecil, angka, titik, garis bawah, atau strip (3-32 karakter)."
    );
  }
  return username;
}

function assertStrongPassword(raw: unknown): string {
  const password = assertNonEmpty(raw, "Kata sandi");
  if (password.length < 8) {
    throw new Error("Kata sandi minimal 8 karakter.");
  }
  return password;
}

async function ensureAnotherActiveAdminExists(excludeUserId: number): Promise<void> {
  const [adminRole] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.code, "admin"))
    .limit(1);

  if (!adminRole) {
    throw new Error("Role sistem admin tidak ditemukan.");
  }

  const [otherActiveAdmin] = await db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(
      and(
        eq(adminUsers.roleId, adminRole.id),
        eq(adminUsers.isActive, true),
        ne(adminUsers.id, excludeUserId)
      )
    )
    .limit(1);

  if (!otherActiveAdmin) {
    throw new Error(
      "Minimal harus ada 1 akun Admin aktif agar sistem tidak terkunci."
    );
  }
}

export async function createUserAccount(input: {
  username: unknown;
  displayName: unknown;
  password: unknown;
  roleId: unknown;
}): Promise<number> {
  const username = assertValidUsername(input.username);
  const displayName = assertNonEmpty(input.displayName, "Nama tampilan");
  const password = assertStrongPassword(input.password);
  const roleId = assertPositiveInt(input.roleId, "Role pengguna");

  const [role] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);

  if (!role) {
    throw new Error("Role yang dipilih tidak ditemukan.");
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();
  const [inserted] = await db
    .insert(adminUsers)
    .values({
      username,
      displayName,
      passwordHash,
      roleId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  return inserted.id;
}

export async function updateUserAccount(
  input: {
    id: unknown;
    displayName: unknown;
    roleId: unknown;
    isActive: boolean;
    newPassword?: unknown;
  },
  actorUserId: number
): Promise<void> {
  const id = assertPositiveInt(input.id, "ID pengguna");
  const displayName = assertNonEmpty(input.displayName, "Nama tampilan");
  const roleId = assertPositiveInt(input.roleId, "Role pengguna");
  const isActive = Boolean(input.isActive);

  const [existing] = await db.query.adminUsers.findMany({
    where: eq(adminUsers.id, id),
    with: { role: true },
    limit: 1,
  });

  if (!existing) {
    throw new Error("Akun pengguna tidak ditemukan.");
  }

  const [nextRole] = await db
    .select()
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);

  if (!nextRole) {
    throw new Error("Role tujuan tidak ditemukan.");
  }

  const losingAdminStatus =
    existing.role.code === "admin" &&
    (nextRole.code !== "admin" || !isActive);

  if (losingAdminStatus) {
    await ensureAnotherActiveAdminExists(id);
  }
  if (id === actorUserId && !isActive) {
    throw new Error("Anda tidak dapat menonaktifkan akun yang sedang dipakai.");
  }

  const patch: Partial<typeof adminUsers.$inferInsert> = {
    displayName,
    roleId,
    isActive,
    updatedAt: new Date(),
  };

  if (
    typeof input.newPassword === "string" &&
    input.newPassword.trim().length > 0
  ) {
    patch.passwordHash = await hashPassword(
      assertStrongPassword(input.newPassword)
    );
  }

  await db.update(adminUsers).set(patch).where(eq(adminUsers.id, id));
}

export async function deleteUserAccount(
  rawId: unknown,
  actorUserId: number
): Promise<void> {
  const id = assertPositiveInt(rawId, "ID pengguna");
  if (id === actorUserId) {
    throw new Error("Anda tidak dapat menghapus akun yang sedang dipakai.");
  }

  const [existing] = await db.query.adminUsers.findMany({
    where: eq(adminUsers.id, id),
    with: { role: true },
    limit: 1,
  });

  if (!existing) {
    throw new Error("Akun pengguna tidak ditemukan.");
  }

  if (existing.role.code === "admin" && existing.isActive) {
    await ensureAnotherActiveAdminExists(id);
  }

  await db.delete(adminUsers).where(eq(adminUsers.id, id));
}
