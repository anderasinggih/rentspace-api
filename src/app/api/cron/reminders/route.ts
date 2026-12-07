import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUserContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { processDueReminders } from "@/services/reminder.service";

function isValidCronBearer(authHeader: string | null): boolean {
  const expected = process.env.CRON_BEARER_TOKEN?.trim() ?? "";
  if (!expected || !authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const token = authHeader.slice(7).trim();
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function isValidBotSecret(secretHeader: string | null): boolean {
  const expected = process.env.WA_BOT_SECRET?.trim() ?? "";
  if (!expected || !secretHeader) {
    return false;
  }
  const a = Buffer.from(secretHeader.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

async function authorizeCronOrAdmin(
  request: NextRequest
): Promise<"allowed" | "unauthorized" | "forbidden"> {
  if (isValidCronBearer(request.headers.get("authorization"))) {
    return "allowed";
  }
  if (isValidBotSecret(request.headers.get("x-bot-secret"))) {
    return "allowed";
  }
  const user = await getAuthenticatedUserContext();
  if (!user) {
    return "unauthorized";
  }
  return hasPermission(user.permissions, "settings.write")
    ? "allowed"
    : "forbidden";
}

export async function POST(request: NextRequest) {
  const authResult = await authorizeCronOrAdmin(request);
  if (authResult === "unauthorized") {
    return NextResponse.json(
      { error: "Token cron atau sesi pengguna tidak valid." },
      { status: 401 }
    );
  }
  if (authResult === "forbidden") {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin menjalankan cron pengingat." },
      { status: 403 }
    );
  }

  try {
    const summary = await processDueReminders();
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menjalankan cron pengingat WhatsApp.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
