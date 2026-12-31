import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { adminUsers, rolePermissions, roles } from "@/db/schema";
import { hasAnyAdminUser, setAdminSessionCookie } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { resolveAllowedLandingPath } from "@/lib/rbac";
import { assertNonEmpty } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";

const ACCOUNT_USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/;
const SETUP_USERNAME_PATTERN = /^[a-z0-9_.-]{3,32}$/;

export class AuthServiceError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function loginAdmin(body: Record<string, unknown>): Promise<{
  redirectTo: string;
}> {
  const username = assertNonEmpty(body.username, "Username").toLowerCase();
  const password = assertNonEmpty(body.password, "Kata sandi");

  const [user] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.username, username))
    .limit(1);

  if (!user) {
    throw new AuthServiceError("Username atau kata sandi salah.", 401);
  }

  if (!user.isActive) {
    throw new AuthServiceError(
      "Akun Anda sedang dinonaktifkan oleh Admin.",
      403
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new AuthServiceError("Username atau kata sandi salah.", 401);
  }

  const permRows = await db
    .select({ permissionKey: rolePermissions.permissionKey })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, user.roleId));

  await setAdminSessionCookie({
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    passwordHash: user.passwordHash,
  });

  await recordActivity({
    actorType: "admin",
    actorUserId: user.id,
    actorName: user.displayName,
    module: "auth",
    action: "auth.login",
    entityType: "user",
    entityId: user.username,
    entityLabel: user.displayName,
    summary: `${user.displayName} (${user.username}) masuk ke dashboard`,
  });

  const permissions = permRows.map((item) => item.permissionKey);
  const redirectTo = resolveAllowedLandingPath(
    user.defaultLandingPath,
    permissions
  );

  return { redirectTo };
}

export async function setupInitialAdmin(
  body: Record<string, unknown>
): Promise<{ redirectTo: string }> {
  const initialized = await hasAnyAdminUser();
  if (initialized) {
    throw new AuthServiceError(
      "Akun admin sudah terdaftar. Gunakan halaman login.",
      403
    );
  }

  const username = assertNonEmpty(body.username, "Username").toLowerCase();
  const displayName = assertNonEmpty(body.displayName, "Nama tampilan");
  const password = assertNonEmpty(body.password, "Kata sandi");

  if (!SETUP_USERNAME_PATTERN.test(username)) {
    throw new AuthServiceError(
      "Username hanya boleh huruf kecil, angka, titik, garis bawah, atau strip (3-32 karakter).",
      400
    );
  }

  const [adminRole] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.code, "admin"))
    .limit(1);

  if (!adminRole) {
    throw new AuthServiceError(
      "Role sistem admin belum tersedia di database. Jalankan migrasi & seed.",
      500
    );
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  const [inserted] = await db
    .insert(adminUsers)
    .values({
      username,
      displayName,
      passwordHash,
      roleId: adminRole.id,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  await setAdminSessionCookie({
    id: inserted.id,
    username,
    displayName,
    passwordHash,
  });

  return { redirectTo: "/dashboard" };
}

export async function updateAdminAccount(
  userId: number,
  body: Record<string, unknown>
): Promise<{
  username: string;
  displayName: string;
  passwordChanged: boolean;
}> {
  const currentPassword = assertNonEmpty(
    body.currentPassword,
    "Kata sandi saat ini"
  );
  const nextUsername = assertNonEmpty(body.username, "Username")
    .trim()
    .toLowerCase();
  const nextDisplayName = assertNonEmpty(body.displayName, "Nama tampilan")
    .trim()
    .slice(0, 120);
  const newPassword =
    typeof body.newPassword === "string" ? body.newPassword : "";
  const confirmPassword =
    typeof body.confirmPassword === "string" ? body.confirmPassword : "";

  if (!ACCOUNT_USERNAME_PATTERN.test(nextUsername)) {
    throw new AuthServiceError(
      "Username harus 3-40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).",
      400
    );
  }

  const [existing] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, userId))
    .limit(1);

  if (!existing) {
    throw new AuthServiceError("Akun tidak ditemukan.", 404);
  }

  const [duplicateUser] = await db
    .select({ id: adminUsers.id })
    .from(adminUsers)
    .where(
      and(eq(adminUsers.username, nextUsername), ne(adminUsers.id, existing.id))
    )
    .limit(1);

  if (duplicateUser) {
    throw new AuthServiceError(
      `Username "${nextUsername}" sudah digunakan akun lain.`,
      409
    );
  }

  const passwordValid = await verifyPassword(
    currentPassword,
    existing.passwordHash
  );
  if (!passwordValid) {
    throw new AuthServiceError("Kata sandi saat ini salah.", 401);
  }

  let nextHash = existing.passwordHash;
  if (newPassword.length > 0) {
    if (newPassword.length < 8) {
      throw new AuthServiceError("Kata sandi baru minimal 8 karakter.", 400);
    }
    if (newPassword !== confirmPassword) {
      throw new AuthServiceError("Konfirmasi kata sandi baru tidak cocok.", 400);
    }
    nextHash = await hashPassword(newPassword);
  }

  await db
    .update(adminUsers)
    .set({
      username: nextUsername,
      displayName: nextDisplayName,
      passwordHash: nextHash,
      updatedAt: new Date(),
    })
    .where(eq(adminUsers.id, existing.id));

  await setAdminSessionCookie({
    id: existing.id,
    username: nextUsername,
    displayName: nextDisplayName,
    passwordHash: nextHash,
  });

  return {
    username: nextUsername,
    displayName: nextDisplayName,
    passwordChanged: newPassword.length > 0,
  };
}

export async function updateUserThemePreference(
  userId: number,
  theme: "dark" | "light"
): Promise<void> {
  await db
    .update(adminUsers)
    .set({ themePreference: theme, updatedAt: new Date() })
    .where(eq(adminUsers.id, userId));
}
