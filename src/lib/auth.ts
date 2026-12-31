import "server-only";
import { count, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import {
  adminUserBranches,
  adminUsers,
  rolePermissions,
  roles,
} from "@/db/schema";
import {
  resolvePreferredBranchIdForActor,
  type BranchScopeMode,
} from "./branch-scope";
import {
  hasAnyPermission,
  hasPermission,
  type PermissionKey,
} from "./rbac";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  SessionPayload,
  signSessionToken,
  verifySessionToken,
} from "./session-token";

export interface UserPreferencesState {
  chatFontSize: "xs" | "sm" | "md" | "lg";
  themePreference: "system" | "dark" | "light";
  defaultDashboardTimeframe: "7d" | "30d" | "90d" | "mtd" | "1y";
  defaultBranchId: number | null;
  defaultLandingPath: string;
  tableDensity: "comfortable" | "compact";
}

export interface AuthenticatedUserContext {
  userId: number;
  username: string;
  displayName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  branchScope: BranchScopeMode;
  allowedBranchIds: number[] | null;
  permissions: PermissionKey[];
  preferences: UserPreferencesState;
}

export async function hasAnyAdminUser(): Promise<boolean> {
  const [row] = await db.select({ total: count() }).from(adminUsers);
  return (row?.total ?? 0) > 0;
}

export async function getAdminSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function getAuthenticatedUserContext(): Promise<AuthenticatedUserContext | null> {
  const session = await getAdminSession();
  if (!session) {
    return null;
  }

  const [user] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, session.userId))
    .limit(1);

  if (!user || !user.isActive) {
    return null;
  }

  const [[role], permRows, assignedRows] = await Promise.all([
    db.select().from(roles).where(eq(roles.id, user.roleId)).limit(1),
    db
      .select({ permissionKey: rolePermissions.permissionKey })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, user.roleId)),
    db
      .select({ branchId: adminUserBranches.branchId })
      .from(adminUserBranches)
      .where(eq(adminUserBranches.userId, user.id)),
  ]);

  if (!role) {
    return null;
  }

  const currentPv = user.passwordHash.slice(0, 16);
  if (session.pv && session.pv !== currentPv) {
    return null;
  }

  const branchScope: BranchScopeMode = user.branchScope;
  const allowedBranchIds =
    branchScope === "all"
      ? null
      : Array.from(new Set(assignedRows.map((item) => item.branchId))).sort(
          (a, b) => a - b
        );

  const actor = { branchScope, allowedBranchIds };

  return {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    roleId: role.id,
    roleCode: role.code,
    roleName: role.name,
    branchScope,
    allowedBranchIds,
    permissions: permRows.map((item) => item.permissionKey as PermissionKey),
    preferences: {
      chatFontSize: user.chatFontSize,
      themePreference: user.themePreference,
      defaultDashboardTimeframe: user.defaultDashboardTimeframe,
      defaultBranchId: resolvePreferredBranchIdForActor(
        actor,
        user.defaultBranchId
      ),
      defaultLandingPath: user.defaultLandingPath,
      tableDensity: user.tableDensity,
    },
  };
}

export async function requireAdminSession(): Promise<AuthenticatedUserContext> {
  const user = await getAuthenticatedUserContext();
  if (!user) {
    const initialized = await hasAnyAdminUser();
    redirect(initialized ? "/admin/login" : "/setup");
  }
  return user;
}

export async function requirePagePermission(
  permission: PermissionKey
): Promise<{ user: AuthenticatedUserContext; allowed: boolean }> {
  const user = await requireAdminSession();
  return {
    user,
    allowed: hasPermission(user.permissions, permission),
  };
}

export async function requireAnyPagePermission(
  permissions: readonly PermissionKey[]
): Promise<{ user: AuthenticatedUserContext; allowed: boolean }> {
  const user = await requireAdminSession();
  return {
    user,
    allowed: hasAnyPermission(user.permissions, permissions),
  };
}

async function isHttpsRequest(): Promise<boolean> {
  const headerStore = await headers();
  const forwardedProto = headerStore.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  const origin = headerStore.get("origin") ?? headerStore.get("referer") ?? "";
  if (origin.startsWith("https://")) {
    return true;
  }
  if (origin.startsWith("http://")) {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

export async function setAdminSessionCookie(user: {
  id: number;
  username: string;
  displayName: string;
  passwordHash?: string;
}): Promise<void> {
  const token = await signSessionToken({
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    pv: user.passwordHash ? user.passwordHash.slice(0, 16) : undefined,
  });
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    isHttpsRequest(),
  ]);
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
