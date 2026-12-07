import { AppShell } from "@/components/app-shell";
import { SettingsGroupForm } from "@/components/settings/settings-group-form";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { listSettingsByGroup } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function SettingsGeneralPage() {
  const { user, allowed } = await requirePagePermission("settings.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Pengaturan"
        subtitle="Profil usaha, link publik, & sapaan WA."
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

  const items = await listSettingsByGroup("general");

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Profil usaha, link publik, & sapaan WA."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <SettingsGroupForm items={items} />
    </AppShell>
  );
}
