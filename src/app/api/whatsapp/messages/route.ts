import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  getWaConversationDetail,
  listWaConversations,
  sendAdminChatMessage,
  sendOrderInvoiceToChat,
} from "@/services/whatsapp.service";

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = (await request.json()) as {
      type?: unknown;
      conversationId?: unknown;
      text?: unknown;
      orderId?: unknown;
    };

    const conversationId = Number(body.conversationId);

    if (body.type === "invoice") {
      const result = await sendOrderInvoiceToChat({
        conversationId,
        orderId: Number(body.orderId),
      });
      const [detail, conversations] = await Promise.all([
        getWaConversationDetail(conversationId, true),
        listWaConversations(),
      ]);
      return NextResponse.json({ ok: true, ...result, detail, conversations });
    }

    await sendAdminChatMessage({
      conversationId,
      text: String(body.text ?? ""),
    });
    const [detail, conversations] = await Promise.all([
      getWaConversationDetail(conversationId, true),
      listWaConversations(),
    ]);
    return NextResponse.json({ ok: true, detail, conversations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengirim pesan WhatsApp.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
