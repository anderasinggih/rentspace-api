import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { listSettingsByGroup, type SettingGroup } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";
import { SettingsGroupForm } from "./settings-group-form";
import { SettingsTabsNav } from "./settings-tabs-nav";

interface SettingsGroupPageProps {
  group: SettingGroup;
  title: string;
  subtitle: string;
  extraContent?: ReactNode;
}

export async function SettingsGroupPage({
  group,
  title,
  subtitle,
  extraContent,
}: SettingsGroupPageProps) {
  const { user, allowed } = await requirePagePermission("settings.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title={title}
        subtitle={subtitle}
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

  const items = await listSettingsByGroup(group);

  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <div className="space-y-6 pb-8">
        <SettingsGroupForm
          items={items}
          canWrite={hasPermission(user.permissions, "settings.write")}
        />
        {extraContent}
      </div>
    </AppShell>
  );
}
