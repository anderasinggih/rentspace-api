import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { assertConversationBranchAccess } from "@/services/branch-guard.service";
import { requestOlderMessagesForConversation } from "@/services/whatsapp.service";

interface SyncHistoryContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: NextRequest,
  context: SyncHistoryContext
) {
  const { session, errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const conversationId = Number(id);
    await assertConversationBranchAccess(session, conversationId);
    const result = await requestOlderMessagesForConversation(conversationId);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal meminta riwayat pesan lebih lama dari WhatsApp.",
      },
      { status: getApiErrorStatus(error) }
    );
  }
}
