import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

export type ThemeMode = "dark" | "light";
export const THEME_COOKIE_NAME = "rp_theme";

export async function resolveInitialTheme(): Promise<ThemeMode> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
  if (fromCookie === "dark" || fromCookie === "light") {
    return fromCookie;
  }

  try {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.settingKey, "default_theme"))
      .limit(1);
    if (row?.value === "light" || row?.value === "dark") {
      return row.value;
    }
  } catch {
    return "dark";
  }

  return "dark";
}
