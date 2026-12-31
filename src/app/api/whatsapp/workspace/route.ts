import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { getWaBotStatus } from "@/services/wa-gateway.service";
import {
  getWaConversationDetail,
  listWaConversations,
  listWaLabels,
  listWaQuickReplies,
} from "@/services/whatsapp.service";

export async function GET() {
  const { session, errorResponse } = await requireApiPermission("chat.view");
  if (errorResponse || !session) {
    return errorResponse;
  }

  const [botStatus, conversations, labels, quickReplies] = await Promise.all([
    getWaBotStatus(),
    listWaConversations(session.allowedBranchIds),
    listWaLabels(),
    listWaQuickReplies(),
  ]);

  const firstId = conversations[0]?.id ?? null;
  const initialDetail = firstId
    ? await getWaConversationDetail(firstId, false)
    : null;

  return NextResponse.json({
    botStatus,
    conversations,
    labels,
    quickReplies,
    initialDetail,
  });
}
