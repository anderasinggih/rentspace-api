import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session-token";

const PUBLIC_PATHS = new Set([
  "/",
  "/katalog",
  "/harga",
  "/lokasi",
  "/sewa",
  "/admin/login",
  "/login",
  "/setup",
  "/manifest.webmanifest",
  "/robots.txt",
  "/sitemap.xml",
]);

function isPublicSeoPrefix(pathname: string): boolean {
  return (
    pathname.startsWith("/katalog/") ||
    pathname.startsWith("/lokasi/") ||
    pathname.startsWith("/sewa/")
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    PUBLIC_PATHS.has(pathname) ||
    isPublicSeoPrefix(pathname) ||
    pathname === "/api/theme" ||
    pathname.startsWith("/api/brand/") ||
    pathname.startsWith("/invoice/") ||
    pathname.startsWith("/api/public/invoice/") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/wa/") ||
    pathname.startsWith("/api/cron/")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Sesi admin tidak valid atau sudah berakhir." },
        { status: 401 }
      );
    }
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\.png$|.*\\.svg$).*)",
  ],
};
