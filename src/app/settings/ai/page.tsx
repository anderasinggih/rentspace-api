import { AppShell } from "@/components/app-shell";
import { AiKeysPanel } from "@/components/settings/ai-keys-panel";
import { SettingsGroupForm } from "@/components/settings/settings-group-form";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { listSettingsByGroup } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";
import { listAiApiKeySlots } from "@/services/ai-keys.service";

export const dynamic = "force-dynamic";

export default async function SettingsAiPage() {
  const { user, allowed } = await requirePagePermission("settings.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Pengaturan"
        subtitle="Model Gemini, 10 API Key, & tema default."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <SettingsTabsNav permissions={user.permissions} />
        <AccessDeniedView />
      </AppShell>
    );
  }

  const canViewAi = hasPermission(user.permissions, "ai.view");
  const [items, slots] = await Promise.all([
    listSettingsByGroup("ai"),
    canViewAi ? listAiApiKeySlots() : Promise.resolve([]),
  ]);

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Model Gemini, 10 API Key, & tema default."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <div className="space-y-8 pb-8">
        <SettingsGroupForm
          items={items}
          canWrite={hasPermission(user.permissions, "settings.write")}
        />
        {canViewAi && <AiKeysPanel initialSlots={slots} />}
      </div>
    </AppShell>
  );
}
