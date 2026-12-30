import { AppShell } from "@/components/app-shell";
import { AdminAccountPanel } from "@/components/settings/admin-account-panel";
import { MyPreferencesPanel } from "@/components/settings/my-preferences-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { listActivePreferenceBranches } from "@/services/admin-preference.service";

export const dynamic = "force-dynamic";

export default async function SettingsPreferencesPage() {
  const user = await requireAdminSession();
  const [initialTheme, branchList] = await Promise.all([
    resolveInitialTheme(user.preferences.themePreference),
    listActivePreferenceBranches(user.allowedBranchIds),
  ]);

  return (
    <AppShell
      title="Pengaturan"
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <div className="space-y-4">
        <MyPreferencesPanel
          initialPreferences={user.preferences}
          branches={branchList}
          roleName={user.roleName}
          permissions={user.permissions}
        />
        <AdminAccountPanel
          initialUsername={user.username}
          initialDisplayName={user.displayName}
        />
      </div>
    </AppShell>
  );
}
