import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import { appSettings } from "@/db/schema";

export type ThemeMode = "dark" | "light";
export const THEME_COOKIE_NAME = "rp_theme";

let cachedDefaultTheme: { value: ThemeMode; expiresAt: number } | null = null;

export function invalidateThemeCache(): void {
  cachedDefaultTheme = null;
}

async function readDefaultThemeSetting(): Promise<ThemeMode> {
  const now = Date.now();
  if (cachedDefaultTheme && cachedDefaultTheme.expiresAt > now) {
    return cachedDefaultTheme.value;
  }
  try {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.settingKey, "default_theme"))
      .limit(1);
    const value: ThemeMode = row?.value === "light" ? "light" : "dark";
    cachedDefaultTheme = { value, expiresAt: now + 30_000 };
    return value;
  } catch {
    return "dark";
  }
}

export const resolveInitialTheme = cache(
  async (
    userThemePreference?: "system" | "dark" | "light"
  ): Promise<ThemeMode> => {
    if (userThemePreference === "dark" || userThemePreference === "light") {
      return userThemePreference;
    }

    const cookieStore = await cookies();
    const fromCookie = cookieStore.get(THEME_COOKIE_NAME)?.value;
    if (fromCookie === "dark" || fromCookie === "light") {
      return fromCookie;
    }

    return readDefaultThemeSetting();
  }
);
