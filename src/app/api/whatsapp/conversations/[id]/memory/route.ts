import { NextRequest, NextResponse } from "next/server";
import { getApiErrorStatus, requireApiPermission } from "@/lib/api-auth";
import { getChatThreadHref } from "@/lib/route-slugs";
import { recordActivity } from "@/services/activity.service";
import { assertConversationBranchAccess } from "@/services/branch-guard.service";
import { refreshConversationMemory } from "@/services/conversation-memory.service";
import {
  getWaConversationDetail,
  listWaConversations,
} from "@/services/whatsapp.service";

interface ConversationMemoryRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: NextRequest,
  context: ConversationMemoryRouteContext
) {
  const { session, errorResponse } = await requireApiPermission("chat.reply");
  if (errorResponse) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const conversationId = Number(id);
    const branchId = await assertConversationBranchAccess(
      session,
      conversationId
    );
    const result = await refreshConversationMemory(conversationId, {
      force: true,
    });
    const [detail, conversations] = await Promise.all([
      getWaConversationDetail(conversationId, false),
      listWaConversations(session.allowedBranchIds),
    ]);

    const label =
      detail.conversation.customerName ??
      detail.conversation.displayName ??
      detail.conversation.phone;

    await recordActivity({
      actorType: "admin",
      actorUserId: session.userId,
      actorName: session.displayName,
      branchId,
      module: "chat",
      action: "chat.memory_refreshed",
      entityType: "conversation",
      entityId: detail.conversation.phone,
      entityLabel: label,
      entityHref: getChatThreadHref(detail.conversation),
      summary: `Meringkas ulang memori konteks AI chat ${label} (${result.processedMessages} pesan)`,
    });

    return NextResponse.json({
      ok: true,
      processedMessages: result.processedMessages,
      detail,
      conversations,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal meringkas ulang memori percakapan.";
    return NextResponse.json(
      { error: message },
      { status: getApiErrorStatus(error) }
    );
  }
}
