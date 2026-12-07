import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { THEME_COOKIE_NAME } from "@/lib/theme";
import {
  getAdminUserPreferences,
  updateAdminUserPreferences,
} from "@/services/admin-preference.service";

export async function GET() {
  const { session, errorResponse } = await requireApiAdmin();
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const preferences = await getAdminUserPreferences(session.userId);
    return NextResponse.json({ preferences });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat preferensi akun.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiAdmin();
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const preferences = await updateAdminUserPreferences(session.userId, {
      chatFontSize: body.chatFontSize,
      themePreference: body.themePreference,
      defaultDashboardTimeframe: body.defaultDashboardTimeframe,
      defaultBranchId: body.defaultBranchId,
      defaultLandingPath: body.defaultLandingPath,
      tableDensity: body.tableDensity,
    });

    const response = NextResponse.json({ ok: true, preferences });
    if (
      preferences.themePreference === "dark" ||
      preferences.themePreference === "light"
    ) {
      response.cookies.set(THEME_COOKIE_NAME, preferences.themePreference, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    } else if (body.themePreference === "system") {
      response.cookies.delete(THEME_COOKIE_NAME);
    }

    return response;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyimpan preferensi akun.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
