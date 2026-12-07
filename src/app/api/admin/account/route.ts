import { and, eq, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { requireApiAdmin } from "@/lib/api-auth";
import { setAdminSessionCookie } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { assertNonEmpty } from "@/lib/validation";

const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/;

export async function PATCH(request: NextRequest) {
  const { session, errorResponse } = await requireApiAdmin();
  if (errorResponse || !session) {
    return (
      errorResponse ??
      NextResponse.json({ error: "Sesi admin tidak valid." }, { status: 401 })
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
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

    if (!USERNAME_PATTERN.test(nextUsername)) {
      return NextResponse.json(
        {
          error:
            "Username harus 3-40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).",
        },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, session.userId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    const [duplicateUser] = await db
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(
        and(
          eq(adminUsers.username, nextUsername),
          ne(adminUsers.id, existing.id)
        )
      )
      .limit(1);

    if (duplicateUser) {
      return NextResponse.json(
        { error: `Username "${nextUsername}" sudah digunakan akun lain.` },
        { status: 409 }
      );
    }

    const passwordValid = await verifyPassword(
      currentPassword,
      existing.passwordHash
    );
    if (!passwordValid) {
      return NextResponse.json(
        { error: "Kata sandi saat ini salah." },
        { status: 401 }
      );
    }

    let nextHash = existing.passwordHash;
    if (newPassword.length > 0) {
      if (newPassword.length < 8) {
        return NextResponse.json(
          { error: "Kata sandi baru minimal 8 karakter." },
          { status: 400 }
        );
      }
      if (newPassword !== confirmPassword) {
        return NextResponse.json(
          { error: "Konfirmasi kata sandi baru tidak cocok." },
          { status: 400 }
        );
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
    });

    return NextResponse.json({
      ok: true,
      username: nextUsername,
      displayName: nextDisplayName,
      passwordChanged: newPassword.length > 0,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui akun admin.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
