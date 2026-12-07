import { AppShell } from "@/components/app-shell";
import { AdminAccountPanel } from "@/components/settings/admin-account-panel";
import { SettingsGroupForm } from "@/components/settings/settings-group-form";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { requireAdminSession } from "@/lib/auth";
import { listSettingsByGroup } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function SettingsGeneralPage() {
  const [session, initialTheme, items] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    listSettingsByGroup("general"),
  ]);

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Profil usaha, link publik, sapaan WA, & akun admin."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav />
      <SettingsGroupForm items={items} />
      <AdminAccountPanel
        initialUsername={session.username}
        initialDisplayName={session.displayName}
      />
    </AppShell>
  );
}
