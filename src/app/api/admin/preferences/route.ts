import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  assertChatFontSize,
  getAdminChatFontSize,
  updateAdminChatFontSize,
} from "@/services/admin-preference.service";

export async function GET() {
  const { session, errorResponse } = await requireApiAdmin();
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const chatFontSize = await getAdminChatFontSize(session.userId);
    return NextResponse.json({ chatFontSize });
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
    const body = (await request.json()) as { chatFontSize?: unknown };
    const size = assertChatFontSize(body.chatFontSize);
    const saved = await updateAdminChatFontSize(session.userId, size);
    return NextResponse.json({ ok: true, chatFontSize: saved });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyimpan preferensi akun.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
