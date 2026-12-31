import "server-only";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  adminUserBranches,
  adminUsers,
  branches,
  rolePermissions,
  roles,
} from "@/db/schema";
import {
  normalizeBranchScopeAssignment,
  type BranchScopeMode,
} from "@/lib/branch-scope";
import { hashPassword } from "@/lib/crypto";
import {
  ALL_PERMISSION_KEYS,
  assertRoleCode,
  assertSystemRolePermissionSafety,
  DEFAULT_ROLE_TEMPLATES,
  getDefaultLandingPathForRole,
  isFullAdminRoleCode,
  validatePermissionKeys,
  type PermissionKey,
} from "@/lib/rbac";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { hydrateAdminUsers } from "./db-hydrate.service";

export interface RoleSummaryView {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: PermissionKey[];
  userCount: number;
}

export interface AccessBranchOptionView {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
}

export interface UserAccountSummaryView {
  id: number;
  username: string;
  displayName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  branchScope: BranchScopeMode;
  branchIds: number[];
  branchNames: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

async function ensureDefaultRolesExist(): Promise<void> {
  const [existingRows, existingPermRows] = await Promise.all([
    db.select().from(roles),
    db.select().from(rolePermissions),
  ]);
  const permsByRole = new Map<number, Set<string>>();
  for (const p of existingPermRows) {
    const set = permsByRole.get(p.roleId) ?? new Set<string>();
    set.add(p.permissionKey);
    permsByRole.set(p.roleId, set);
  }
  const existingMap = new Map(existingRows.map((row) => [row.code, row]));
  const missing = DEFAULT_ROLE_TEMPLATES.filter(
    (tpl) => !existingMap.has(tpl.code)
  );

  const missingFullPerms: Array<{ roleId: number; permissionKey: string }> = [];
  for (const row of existingRows) {
    if (!isFullAdminRoleCode(row.code)) {
      continue;
    }
    const granted = permsByRole.get(row.id) ?? new Set<string>();
    for (const key of ALL_PERMISSION_KEYS) {
      if (!granted.has(key)) {
        missingFullPerms.push({ roleId: row.id, permissionKey: key });
      }
    }
  }

  if (missing.length === 0 && missingFullPerms.length === 0) {
    return;
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    for (const tpl of missing) {
      const [inserted] = await tx
        .insert(roles)
        .values({
          code: tpl.code,
          name: tpl.name,
          description: tpl.description,
          isSystem: tpl.isSystem,
          createdAt: now,
          updatedAt: now,
        })
        .$returningId();

      if (tpl.permissions.length > 0) {
        await tx.insert(rolePermissions).values(
          tpl.permissions.map((perm) => ({
            roleId: inserted.id,
            permissionKey: perm,
          }))
        );
      }
    }

    if (missingFullPerms.length > 0) {
      await tx.insert(rolePermissions).values(missingFullPerms);
    }
  });
}

export async function listBranchesForAccessControl(): Promise<
  AccessBranchOptionView[]
> {
  return db
    .select({
      id: branches.id,
      code: branches.code,
      name: branches.name,
      isActive: branches.isActive,
    })
    .from(branches)
    .orderBy(asc(branches.id));
}

export async function listRolesWithPermissions(): Promise<RoleSummaryView[]> {
  await ensureDefaultRolesExist();
  const [roleRows, permRows, userRows] = await Promise.all([
    db.select().from(roles).orderBy(asc(roles.id)),
    db.select().from(rolePermissions),
    db.select({ id: adminUsers.id, roleId: adminUsers.roleId }).from(adminUsers),
  ]);

  const permsByRole = new Map<number, PermissionKey[]>();
  for (const p of permRows) {
    const list = permsByRole.get(p.roleId) ?? [];
    list.push(p.permissionKey as PermissionKey);
    permsByRole.set(p.roleId, list);
  }
  const userCountByRole = new Map<number, number>();
  for (const u of userRows) {
    userCountByRole.set(u.roleId, (userCountByRole.get(u.roleId) ?? 0) + 1);
  }

  return roleRows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissions: permsByRole.get(row.id) ?? [],
    userCount: userCountByRole.get(row.id) ?? 0,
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
  if (existing.isSystem || isFullAdminRoleCode(existing.code)) {
    throw new Error("Role sistem Owner/Admin tidak dapat dihapus.");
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
  const rawRows = await db
    .select()
    .from(adminUsers)
    .orderBy(asc(adminUsers.id));
  const rows = await hydrateAdminUsers(rawRows);

  return rows.map((row) => {
    const sortedAssigned = [...row.assignedBranches].sort(
      (a, b) => a.branchId - b.branchId
    );
    return {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      roleId: row.roleId,
      roleCode: row.role.code,
      roleName: row.role.name,
      branchScope: row.branchScope,
      branchIds: sortedAssigned.map((item) => item.branchId),
      branchNames: sortedAssigned.map((item) => item.branch.name),
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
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

async function assertBranchesExist(branchIds: number[]): Promise<void> {
  if (branchIds.length === 0) {
    return;
  }
  const found = await db
    .select({ id: branches.id })
    .from(branches)
    .where(inArray(branches.id, branchIds));

  if (found.length !== branchIds.length) {
    throw new Error("Salah satu cabang tugas yang dipilih tidak ditemukan.");
  }
}

async function ensureAnotherActiveFullOwnerExists(
  excludeUserId: number
): Promise<void> {
  const fullRoles = await db
    .select({ id: roles.id })
    .from(roles)
    .where(inArray(roles.code, ["admin", "owner"]));

  const fullRoleIds = fullRoles.map((r) => r.id);
  if (fullRoleIds.length === 0) {
    throw new Error("Role sistem Owner/Admin tidak ditemukan.");
  }

  const [otherActiveOwner] = await db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(
      and(
        inArray(adminUsers.roleId, fullRoleIds),
        eq(adminUsers.branchScope, "all"),
        eq(adminUsers.isActive, true),
        ne(adminUsers.id, excludeUserId)
      )
    )
    .limit(1);

  if (!otherActiveOwner) {
    throw new Error(
      "Minimal harus ada 1 akun Owner/Admin aktif dengan cakupan Semua Cabang agar sistem tidak terkunci."
    );
  }
}

export async function createUserAccount(input: {
  username: unknown;
  displayName: unknown;
  password: unknown;
  roleId: unknown;
  branchScope?: unknown;
  branchIds?: unknown;
}): Promise<number> {
  const username = assertValidUsername(input.username);
  const displayName = assertNonEmpty(input.displayName, "Nama tampilan");
  const password = assertStrongPassword(input.password);
  const roleId = assertPositiveInt(input.roleId, "Role pengguna");

  const [role] = await db
    .select({ id: roles.id, code: roles.code })
    .from(roles)
    .where(eq(roles.id, roleId))
    .limit(1);

  if (!role) {
    throw new Error("Role yang dipilih tidak ditemukan.");
  }

  const scopeAssignment = normalizeBranchScopeAssignment({
    branchScope: input.branchScope ?? "all",
    branchIds: input.branchIds ?? [],
  });
  await assertBranchesExist(scopeAssignment.branchIds);

  const passwordHash = await hashPassword(password);
  const now = new Date();
  const defaultBranchId =
    scopeAssignment.branchScope === "assigned"
      ? (scopeAssignment.branchIds[0] ?? null)
      : null;
  const defaultLandingPath = getDefaultLandingPathForRole(role.code);

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(adminUsers)
      .values({
        username,
        displayName,
        passwordHash,
        roleId,
        branchScope: scopeAssignment.branchScope,
        defaultBranchId,
        defaultLandingPath,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    if (
      scopeAssignment.branchScope === "assigned" &&
      scopeAssignment.branchIds.length > 0
    ) {
      await tx.insert(adminUserBranches).values(
        scopeAssignment.branchIds.map((branchId) => ({
          userId: inserted.id,
          branchId,
          createdAt: now,
        }))
      );
    }

    return inserted.id;
  });
}

export async function updateUserAccount(
  input: {
    id: unknown;
    displayName: unknown;
    roleId: unknown;
    isActive: boolean;
    branchScope?: unknown;
    branchIds?: unknown;
    newPassword?: unknown;
  },
  actorUserId: number
): Promise<void> {
  const id = assertPositiveInt(input.id, "ID pengguna");
  const displayName = assertNonEmpty(input.displayName, "Nama tampilan");
  const roleId = assertPositiveInt(input.roleId, "Role pengguna");
  const isActive = Boolean(input.isActive);

  const rawExisting = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, id))
    .limit(1);
  const [existing] = await hydrateAdminUsers(rawExisting);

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

  const hasExplicitBranchUpdate = input.branchScope !== undefined;
  const scopeAssignment = hasExplicitBranchUpdate
    ? normalizeBranchScopeAssignment({
        branchScope: input.branchScope,
        branchIds: input.branchIds ?? [],
      })
    : {
        branchScope: existing.branchScope,
        branchIds: existing.assignedBranches.map((item) => item.branchId),
      };

  if (hasExplicitBranchUpdate) {
    await assertBranchesExist(scopeAssignment.branchIds);
  }

  const wasFullOwner =
    isFullAdminRoleCode(existing.role.code) &&
    existing.branchScope === "all" &&
    existing.isActive;
  const willRemainFullOwner =
    isFullAdminRoleCode(nextRole.code) &&
    scopeAssignment.branchScope === "all" &&
    isActive;

  if (wasFullOwner && !willRemainFullOwner) {
    await ensureAnotherActiveFullOwnerExists(id);
  }
  if (id === actorUserId && !isActive) {
    throw new Error("Anda tidak dapat menonaktifkan akun yang sedang dipakai.");
  }

  const now = new Date();
  const patch: Partial<typeof adminUsers.$inferInsert> = {
    displayName,
    roleId,
    branchScope: scopeAssignment.branchScope,
    isActive,
    updatedAt: now,
  };

  if (scopeAssignment.branchScope === "assigned") {
    const allowedSet = new Set(scopeAssignment.branchIds);
    if (!existing.defaultBranchId || !allowedSet.has(existing.defaultBranchId)) {
      patch.defaultBranchId = scopeAssignment.branchIds[0] ?? null;
    }
  }

  if (
    typeof input.newPassword === "string" &&
    input.newPassword.trim().length > 0
  ) {
    patch.passwordHash = await hashPassword(
      assertStrongPassword(input.newPassword)
    );
  }

  await db.transaction(async (tx) => {
    await tx.update(adminUsers).set(patch).where(eq(adminUsers.id, id));

    if (hasExplicitBranchUpdate) {
      await tx
        .delete(adminUserBranches)
        .where(eq(adminUserBranches.userId, id));

      if (
        scopeAssignment.branchScope === "assigned" &&
        scopeAssignment.branchIds.length > 0
      ) {
        await tx.insert(adminUserBranches).values(
          scopeAssignment.branchIds.map((branchId) => ({
            userId: id,
            branchId,
            createdAt: now,
          }))
        );
      }
    }
  });
}

export async function deleteUserAccount(
  rawId: unknown,
  actorUserId: number
): Promise<void> {
  const id = assertPositiveInt(rawId, "ID pengguna");
  if (id === actorUserId) {
    throw new Error("Anda tidak dapat menghapus akun yang sedang dipakai.");
  }

  const rawExisting = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, id))
    .limit(1);
  const [existing] = await hydrateAdminUsers(rawExisting);

  if (!existing) {
    throw new Error("Akun pengguna tidak ditemukan.");
  }

  if (
    isFullAdminRoleCode(existing.role.code) &&
    existing.branchScope === "all" &&
    existing.isActive
  ) {
    await ensureAnotherActiveFullOwnerExists(id);
  }

  await db.delete(adminUsers).where(eq(adminUsers.id, id));
}
