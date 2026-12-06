import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { setAdminSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { assertNonEmpty } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const username = assertNonEmpty(body.username, "Username").toLowerCase();
    const password = assertNonEmpty(body.password, "Kata sandi");

    const [user] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.username, username))
      .limit(1);

    if (!user) {
      return NextResponse.json(
        { error: "Username atau kata sandi salah." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Username atau kata sandi salah." },
        { status: 401 }
      );
    }

    await setAdminSessionCookie({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal login.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
