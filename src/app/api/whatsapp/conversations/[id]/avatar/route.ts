import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { assertConversationBranchAccess } from "@/services/branch-guard.service";
import { syncConversationAvatar } from "@/services/whatsapp.service";

interface AvatarRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: NextRequest,
  context: AvatarRouteContext
) {
  const { session, errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const conversationId = Number(id);
    await assertConversationBranchAccess(session, conversationId);
    const avatarUrl = await syncConversationAvatar(conversationId, true);
    return NextResponse.json({ ok: true, avatarUrl });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal menyinkronkan foto profil WhatsApp.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
