import { asc } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { db } from "@/db";
import { waQuickReplies } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getAdminChatFontSize } from "@/services/admin-preference.service";
import { getWaBotStatus } from "@/services/wa-gateway.service";
import {
  getWaConversationDetail,
  listWaConversations,
  listWaLabels,
} from "@/services/whatsapp.service";

export const dynamic = "force-dynamic";

interface ChatPageProps {
  searchParams: Promise<{ conversationId?: string; messageId?: string }>;
}

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const [
    params,
    session,
    initialTheme,
    botStatus,
    conversations,
    labels,
    quickReplies,
  ] = await Promise.all([
    searchParams,
    requireAdminSession(),
    resolveInitialTheme(),
    getWaBotStatus(),
    listWaConversations(),
    listWaLabels(),
    db
      .select({
        id: waQuickReplies.id,
        shortcut: waQuickReplies.shortcut,
        title: waQuickReplies.title,
        content: waQuickReplies.content,
      })
      .from(waQuickReplies)
      .orderBy(asc(waQuickReplies.shortcut), asc(waQuickReplies.id)),
  ]);

  const initialChatFontSize = await getAdminChatFontSize(session.userId);
  const requestedId = params.conversationId
    ? Number(params.conversationId)
    : null;
  const matchedRequested =
    requestedId && conversations.some((conv) => conv.id === requestedId)
      ? requestedId
      : null;

  const targetConversationId = matchedRequested ?? conversations[0]?.id ?? null;
  const initialDetail = targetConversationId
    ? await getWaConversationDetail(targetConversationId, false)
    : null;
  const requestedMessageId = params.messageId ? Number(params.messageId) : null;
  const initialHighlightMessageId =
    requestedMessageId && Number.isInteger(requestedMessageId)
      ? requestedMessageId
      : null;

  return (
    <AppShell
      title="Live Chat"
      subtitle="Chat WA, mode AI, & kirim QRIS."
      adminName={session.displayName}
      initialTheme={initialTheme}
      fullViewport
    >
      <ChatWorkspace
        initialBotStatus={botStatus}
        initialConversations={conversations}
        initialDetail={initialDetail}
        initialLabels={labels}
        initialQuickReplies={quickReplies}
        initialChatFontSize={initialChatFontSize}
        initialOpenThread={Boolean(matchedRequested)}
        initialHighlightMessageId={initialHighlightMessageId}
      />
    </AppShell>
  );
}
