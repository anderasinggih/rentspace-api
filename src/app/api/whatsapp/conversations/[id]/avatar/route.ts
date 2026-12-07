import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { syncConversationAvatar } from "@/services/whatsapp.service";

interface AvatarRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: NextRequest,
  context: AvatarRouteContext
) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const avatarUrl = await syncConversationAvatar(Number(id), true);
    return NextResponse.json({ ok: true, avatarUrl });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyinkronkan foto profil WhatsApp.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
