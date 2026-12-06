import { NextRequest, NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  getWaConversationDetail,
  listWaConversations,
  setConversationMode,
} from "@/services/whatsapp.service";

interface ConversationRouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  context: ConversationRouteContext
) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const detail = await getWaConversationDetail(Number(id), true);
    return NextResponse.json(detail);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat percakapan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: ConversationRouteContext
) {
  const { errorResponse } = await requireApiAdmin();
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { mode?: unknown };
    if (body.mode !== "ai_auto" && body.mode !== "human_takeover") {
      return NextResponse.json(
        { error: "Mode percakapan harus 'ai_auto' atau 'human_takeover'." },
        { status: 400 }
      );
    }

    const conversationId = Number(id);
    await setConversationMode(conversationId, body.mode);
    const [detail, conversations] = await Promise.all([
      getWaConversationDetail(conversationId, false),
      listWaConversations(),
    ]);
    return NextResponse.json({ ok: true, detail, conversations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengubah mode chat.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
