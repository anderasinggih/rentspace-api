import { AppShell } from "@/components/app-shell";
import { requireAdminSession } from "@/lib/auth";
import { listSettingsByGroup, type SettingGroup } from "@/lib/settings";
import { resolveInitialTheme } from "@/lib/theme";
import { SettingsGroupForm } from "./settings-group-form";
import { SettingsTabsNav } from "./settings-tabs-nav";

interface SettingsGroupPageProps {
  group: SettingGroup;
  title: string;
  subtitle: string;
}

export async function SettingsGroupPage({
  group,
  title,
  subtitle,
}: SettingsGroupPageProps) {
  const [session, initialTheme, items] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    listSettingsByGroup(group),
  ]);

  return (
    <AppShell
      title={title}
      subtitle={subtitle}
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav />
      <SettingsGroupForm items={items} />
    </AppShell>
  );
}
