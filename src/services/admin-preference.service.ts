import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { adminUsers, branches } from "@/db/schema";
import { LANDING_PATH_OPTIONS } from "@/lib/rbac";
import { assertPositiveInt } from "@/lib/validation";

export type ChatFontSize = "xs" | "sm" | "md" | "lg";
export type ThemePreference = "system" | "dark" | "light";
export type DefaultDashboardTimeframe = "7d" | "30d" | "90d" | "mtd" | "1y";
export type TableDensity = "comfortable" | "compact";

export interface AdminUserPreferencesView {
  chatFontSize: ChatFontSize;
  themePreference: ThemePreference;
  defaultDashboardTimeframe: DefaultDashboardTimeframe;
  defaultBranchId: number | null;
  defaultLandingPath: string;
  tableDensity: TableDensity;
}

const ALLOWED_FONT_SIZES = new Set<string>(["xs", "sm", "md", "lg"]);
const ALLOWED_THEMES = new Set<string>(["system", "dark", "light"]);
const ALLOWED_TIMEFRAMES = new Set<string>(["7d", "30d", "90d", "mtd", "1y"]);
const ALLOWED_DENSITIES = new Set<string>(["comfortable", "compact"]);
const ALLOWED_LANDING_PATHS = new Set<string>(
  LANDING_PATH_OPTIONS.map((item) => item.path)
);

function assertChatFontSize(value: unknown): ChatFontSize {
  if (typeof value !== "string" || !ALLOWED_FONT_SIZES.has(value)) {
    throw new Error("Ukuran chat harus salah satu dari: xs, sm, md, lg.");
  }
  return value as ChatFontSize;
}

function assertThemePreference(value: unknown): ThemePreference {
  if (typeof value !== "string" || !ALLOWED_THEMES.has(value)) {
    throw new Error("Tema akun harus salah satu dari: system, dark, light.");
  }
  return value as ThemePreference;
}

function assertDefaultDashboardTimeframe(
  value: unknown
): DefaultDashboardTimeframe {
  if (typeof value !== "string" || !ALLOWED_TIMEFRAMES.has(value)) {
    throw new Error(
      "Timeframe default dashboard harus salah satu dari: 7d, 30d, 90d, mtd, 1y."
    );
  }
  return value as DefaultDashboardTimeframe;
}

function assertTableDensity(value: unknown): TableDensity {
  if (typeof value !== "string" || !ALLOWED_DENSITIES.has(value)) {
    throw new Error(
      "Kepadatan tampilan harus bernilai 'comfortable' atau 'compact'."
    );
  }
  return value as TableDensity;
}

function assertLandingPath(value: unknown): string {
  if (typeof value !== "string" || !ALLOWED_LANDING_PATHS.has(value)) {
    throw new Error("Halaman awal setelah login tidak valid.");
  }
  return value;
}

export async function getAdminUserPreferences(
  adminUserId: number
): Promise<AdminUserPreferencesView> {
  const id = assertPositiveInt(adminUserId, "ID akun");
  const [row] = await db
    .select({
      chatFontSize: adminUsers.chatFontSize,
      themePreference: adminUsers.themePreference,
      defaultDashboardTimeframe: adminUsers.defaultDashboardTimeframe,
      defaultBranchId: adminUsers.defaultBranchId,
      defaultLandingPath: adminUsers.defaultLandingPath,
      tableDensity: adminUsers.tableDensity,
    })
    .from(adminUsers)
    .where(eq(adminUsers.id, id))
    .limit(1);

  if (!row) {
    throw new Error("Akun pengguna tidak ditemukan.");
  }
  return row;
}

export async function updateAdminUserPreferences(
  adminUserId: number,
  input: {
    chatFontSize?: unknown;
    themePreference?: unknown;
    defaultDashboardTimeframe?: unknown;
    defaultBranchId?: unknown;
    defaultLandingPath?: unknown;
    tableDensity?: unknown;
  }
): Promise<AdminUserPreferencesView> {
  const id = assertPositiveInt(adminUserId, "ID akun");
  const patch: Partial<typeof adminUsers.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.chatFontSize !== undefined) {
    patch.chatFontSize = assertChatFontSize(input.chatFontSize);
  }
  if (input.themePreference !== undefined) {
    patch.themePreference = assertThemePreference(input.themePreference);
  }
  if (input.defaultDashboardTimeframe !== undefined) {
    patch.defaultDashboardTimeframe = assertDefaultDashboardTimeframe(
      input.defaultDashboardTimeframe
    );
  }
  if (input.defaultBranchId !== undefined) {
    if (
      input.defaultBranchId === null ||
      input.defaultBranchId === "" ||
      input.defaultBranchId === 0
    ) {
      patch.defaultBranchId = null;
    } else {
      const branchId = assertPositiveInt(
        input.defaultBranchId,
        "Cabang default"
      );
      const [branch] = await db
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.id, branchId))
        .limit(1);
      if (!branch) {
        throw new Error("Cabang default tidak ditemukan.");
      }
      patch.defaultBranchId = branch.id;
    }
  }
  if (input.defaultLandingPath !== undefined) {
    patch.defaultLandingPath = assertLandingPath(input.defaultLandingPath);
  }
  if (input.tableDensity !== undefined) {
    patch.tableDensity = assertTableDensity(input.tableDensity);
  }

  await db.update(adminUsers).set(patch).where(eq(adminUsers.id, id));
  return getAdminUserPreferences(id);
}

export async function listActivePreferenceBranches(
  allowedBranchIds?: number[] | null
): Promise<Array<{ id: number; name: string }>> {
  const scopedIds = Array.isArray(allowedBranchIds) ? allowedBranchIds : null;
  if (scopedIds && scopedIds.length === 0) {
    return [];
  }
  return db
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .where(
      scopedIds
        ? and(eq(branches.isActive, true), inArray(branches.id, scopedIds))
        : eq(branches.isActive, true)
    )
    .orderBy(asc(branches.id));
}
