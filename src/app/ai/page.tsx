import { AiWorkspace } from "@/components/ai/ai-workspace";
import { AppShell } from "@/components/app-shell";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { listAiApiKeySlots } from "@/services/ai-keys.service";
import { listKnowledgeDocs } from "@/services/ai-knowledge.service";
import { getGeminiConfig, listRecentAiLogs } from "@/services/gemini.service";

export const dynamic = "force-dynamic";

export default async function AiPage() {
  const { user, allowed } = await requirePagePermission("ai.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Gemini AI"
        subtitle="Rules .md, uji AI, dan log 10 kunci."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const [config, slots, docs, logs] = await Promise.all([
    getGeminiConfig(),
    listAiApiKeySlots(),
    listKnowledgeDocs(),
    listRecentAiLogs(30),
  ]);

  return (
    <AppShell
      title="Gemini AI"
      subtitle="Rules .md, uji AI, dan log 10 kunci."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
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
