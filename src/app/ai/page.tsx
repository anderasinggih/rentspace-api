import { AppShell } from "@/components/app-shell";
import { AiWorkspace } from "@/components/ai/ai-workspace";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { listAiApiKeySlots } from "@/services/ai-keys.service";
import { listKnowledgeDocs } from "@/services/ai-knowledge.service";
import { getGeminiConfig, listRecentAiLogs } from "@/services/gemini.service";

export const dynamic = "force-dynamic";

export default async function AiPage() {
  const [session, initialTheme, config, slots, docs, logs] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getGeminiConfig(),
    listAiApiKeySlots(),
    listKnowledgeDocs(),
    listRecentAiLogs(30),
  ]);

  return (
    <AppShell
      title="Gemini AI & Knowledge .md"
      subtitle="Kelola dokumen rules Markdown (import/export), uji respons AI, dan pantau failover 10 kunci API."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <AiWorkspace
        initialConfig={config}
        initialSlots={slots}
        initialDocs={docs}
        initialLogs={logs}
      />
    </AppShell>
  );
}
