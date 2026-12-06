import { NextRequest, NextResponse } from "next/server";
import { THEME_COOKIE_NAME } from "@/lib/theme";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { theme?: string };
    const theme = body.theme;
    if (theme !== "dark" && theme !== "light") {
      return NextResponse.json(
        { error: "Tema harus bernilai 'dark' atau 'light'." },
        { status: 400 }
      );
    }

    const response = NextResponse.json({ ok: true, theme });
    response.cookies.set(THEME_COOKIE_NAME, theme, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Gagal mengubah tema." },
      { status: 400 }
    );
  }
}
