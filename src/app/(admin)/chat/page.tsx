"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type ComponentProps, Suspense, useEffect } from "react";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { useAdminSession } from "@/lib/admin-session-context";
import { useCachedQuery } from "@/lib/client-cache";
import { hasPermission } from "@/lib/rbac";
import { getChatThreadHref } from "@/lib/route-slugs";

type ChatProps = ComponentProps<typeof ChatWorkspace>;

interface ChatWorkspacePayload {
  botStatus: ChatProps["initialBotStatus"];
  conversations: ChatProps["initialConversations"];
  labels: ChatProps["initialLabels"];
  quickReplies: ChatProps["initialQuickReplies"];
  initialDetail: ChatProps["initialDetail"];
}

function ChatPageInner() {
  const user = useAdminSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const allowed = hasPermission(user.permissions, "chat.view");

  const { data, error, isLoading, refresh } =
    useCachedQuery<ChatWorkspacePayload>(
      allowed ? "chat:workspace" : null,
      allowed ? "/api/whatsapp/workspace" : null,
      { staleMs: 5_000 }
    );

  const requestedIdRaw = searchParams.get("conversationId");
  const requestedMsgRaw = searchParams.get("messageId");
  const requestedId = requestedIdRaw ? Number(requestedIdRaw) : null;
  const requestedMsg = requestedMsgRaw ? Number(requestedMsgRaw) : null;

  useEffect(() => {
    if (!data || !requestedId) {
      return;
    }
    const matched =
      data.conversations.find((conv) => conv.id === requestedId) ?? null;
    if (matched) {
      router.replace(getChatThreadHref(matched, requestedMsg));
    }
  }, [data, requestedId, requestedMsg, router]);

  if (!allowed) {
    return <AccessDeniedView />;
  }

  if (isLoading || !data) {
    if (error) {
      return (
        <div className="space-y-3 py-6 text-center">
          <p className="text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="cursor-pointer rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
          >
            Coba Lagi
          </button>
        </div>
      );
    }
    return (
      <div className="p-4">
        <PageSkeleton />
      </div>
    );
  }

  const initialHighlightMessageId =
    requestedMsg && Number.isInteger(requestedMsg) ? requestedMsg : null;

  return (
    <ChatWorkspace
      initialBotStatus={data.botStatus}
      initialConversations={data.conversations}
      initialDetail={data.initialDetail}
      initialLabels={data.labels}
      initialQuickReplies={data.quickReplies}
      initialChatFontSize={user.preferences.chatFontSize}
      initialOpenThread={false}
      initialHighlightMessageId={initialHighlightMessageId}
      canReply={hasPermission(user.permissions, "chat.reply")}
    />
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4">
          <PageSkeleton />
        </div>
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}
