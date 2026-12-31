import { notFound, redirect } from "next/navigation";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { canAccessBranch } from "@/lib/branch-scope";
import { hasPermission } from "@/lib/rbac";
import { resolveConversationByRouteSegment } from "@/services/customer-profile.service";
import { getWaBotStatus } from "@/services/wa-gateway.service";
import {
  getWaConversationDetail,
  listWaConversations,
  listWaLabels,
  listWaQuickReplies,
} from "@/services/whatsapp.service";

export const dynamic = "force-dynamic";

interface ChatContactPageProps {
  params: Promise<{ contact: string }>;
  searchParams: Promise<{ messageId?: string }>;
}

export default async function ChatContactPage({
  params,
  searchParams,
}: ChatContactPageProps) {
  const [{ contact }, query, { user, allowed }] = await Promise.all([
    params,
    searchParams,
    requirePagePermission("chat.view"),
  ]);

  if (!allowed) {
    return <AccessDeniedView />;
  }

  const resolved = await resolveConversationByRouteSegment(contact, "thread");
  if (!resolved) {
    notFound();
  }
  if (resolved.redirectTo) {
    const suffix = query.messageId
      ? `?messageId=${encodeURIComponent(query.messageId)}`
      : "";
    redirect(`${resolved.redirectTo}${suffix}`);
  }

  const [botStatus, conversations, labels, quickReplies, initialDetail] =
    await Promise.all([
      getWaBotStatus(),
      listWaConversations(user.allowedBranchIds),
      listWaLabels(),
      listWaQuickReplies(),
      getWaConversationDetail(resolved.conversationId, false),
    ]);

  if (
    initialDetail.conversation.branchId !== null &&
    !canAccessBranch(user, initialDetail.conversation.branchId)
  ) {
    return <AccessDeniedView />;
  }

  const requestedMessageId = query.messageId ? Number(query.messageId) : null;
  const initialHighlightMessageId =
    requestedMessageId && Number.isInteger(requestedMessageId)
      ? requestedMessageId
      : null;

  return (
    <ChatWorkspace
      initialBotStatus={botStatus}
      initialConversations={conversations}
      initialDetail={initialDetail}
      initialLabels={labels}
      initialQuickReplies={quickReplies}
      initialChatFontSize={user.preferences.chatFontSize}
      initialOpenThread
      initialHighlightMessageId={initialHighlightMessageId}
      canReply={hasPermission(user.permissions, "chat.reply")}
    />
  );
}
