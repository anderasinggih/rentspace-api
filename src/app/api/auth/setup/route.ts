import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { hasAnyAdminUser, setAdminSessionCookie } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { assertNonEmpty } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    const initialized = await hasAnyAdminUser();
    if (initialized) {
      return NextResponse.json(
        { error: "Akun admin sudah terdaftar. Gunakan halaman login." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const username = assertNonEmpty(body.username, "Username").toLowerCase();
    const displayName = assertNonEmpty(body.displayName, "Nama tampilan");
    const password = assertNonEmpty(body.password, "Kata sandi");

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      return NextResponse.json(
        {
          error:
            "Username hanya boleh huruf kecil, angka, titik, garis bawah, atau strip (3-32 karakter).",
        },
        { status: 400 }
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
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    await setAdminSessionCookie({
      id: inserted.id,
      username,
      displayName,
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat akun admin.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
