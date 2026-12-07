import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { requestOlderMessagesForConversation } from "@/services/whatsapp.service";

interface SyncHistoryContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: NextRequest,
  context: SyncHistoryContext
) {
  const { errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const result = await requestOlderMessagesForConversation(Number(id));
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal meminta riwayat pesan lebih lama dari WhatsApp.",
      },
      { status: 400 }
    );
  }
}
