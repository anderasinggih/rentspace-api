import { AppShell } from "@/components/app-shell";
import { AiKeysPanel } from "@/components/settings/ai-keys-panel";
import { SettingsGroupForm } from "@/components/settings/settings-group-form";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { requireAdminSession } from "@/lib/auth";
import { listSettingsByGroup } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";
import { listAiApiKeySlots } from "@/services/ai-keys.service";

export const dynamic = "force-dynamic";

export default async function SettingsAiPage() {
  const [session, initialTheme, items, slots] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    listSettingsByGroup("ai"),
    listAiApiKeySlots(),
  ]);

  return (
    <AppShell
      title="Pengaturan — AI & Tampilan"
      subtitle="Model Gemini AI manual, 10 API Key failover terenkripsi, dan tema aplikasi."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav />
      <div className="space-y-8">
        <SettingsGroupForm items={items} />
        <AiKeysPanel initialSlots={slots} />
      </div>
    </AppShell>
  );
}
