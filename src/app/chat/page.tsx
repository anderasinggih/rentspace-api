import { AppShell } from "@/components/app-shell";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getWaBotStatus } from "@/services/wa-gateway.service";
import {
  getWaConversationDetail,
  listWaConversations,
} from "@/services/whatsapp.service";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const [session, initialTheme, botStatus, conversations] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getWaBotStatus(),
    listWaConversations(),
  ]);

  const initialDetail = conversations[0]
    ? await getWaConversationDetail(conversations[0].id, false)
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
      />
    </AppShell>
  );
}
