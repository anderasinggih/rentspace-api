import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { adminUsers } from "@/db/schema";
import { setAdminSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { resolveAllowedLandingPath } from "@/lib/rbac";
import { assertNonEmpty } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const username = assertNonEmpty(body.username, "Username").toLowerCase();
    const password = assertNonEmpty(body.password, "Kata sandi");

    const user = await db.query.adminUsers.findFirst({
      where: eq(adminUsers.username, username),
      with: {
        role: {
          with: {
            permissions: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "Username atau kata sandi salah." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Akun Anda sedang dinonaktifkan oleh Admin." },
        { status: 403 }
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

    await recordActivity({
      actorType: "admin",
      actorUserId: user.id,
      actorName: user.displayName,
      module: "auth",
      action: "auth.login",
      entityType: "user",
      entityId: user.username,
      entityLabel: user.displayName,
      summary: `${user.displayName} (${user.username}) masuk ke dashboard`,
    });

    const permissions = (user.role?.permissions ?? []).map(
      (item) => item.permissionKey
    );
    const redirectTo = resolveAllowedLandingPath(
      user.defaultLandingPath,
      permissions
    );

    return NextResponse.json({ ok: true, redirectTo });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal login.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
