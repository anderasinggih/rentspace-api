import { AppShell } from "@/components/app-shell";
import { CrmSettingsPanel } from "@/components/settings/crm-settings-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import {
  listCrmLevels,
  listCrmStatuses,
  listRentalPurposes,
} from "@/services/crm-config.service";

export const dynamic = "force-dynamic";

export default async function SettingsCrmPage() {
  const { user, allowed } = await requirePagePermission("settings.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Pengaturan"
        subtitle="Peringkat Level 1–100 & Status CRM dinamis."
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

  const [statuses, levels, purposes] = await Promise.all([
    listCrmStatuses(true),
    listCrmLevels(),
    listRentalPurposes(true),
  ]);

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Peringkat Level 1–100, Status CRM, & Tujuan Sewa dinamis."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <CrmSettingsPanel
        initialStatuses={statuses}
        initialLevels={levels}
        initialPurposes={purposes}
        canWrite={hasPermission(user.permissions, "settings.write")}
      />
    </AppShell>
  );
}
