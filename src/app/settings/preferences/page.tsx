import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { AdminAccountPanel } from "@/components/settings/admin-account-panel";
import { MyPreferencesPanel } from "@/components/settings/my-preferences-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { db } from "@/db";
import { branches } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function SettingsPreferencesPage() {
  const user = await requireAdminSession();
  const [initialTheme, branchList] = await Promise.all([
    resolveInitialTheme(user.preferences.themePreference),
    db
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(eq(branches.isActive, true))
      .orderBy(asc(branches.id)),
  ]);

  return (
    <AppShell
      title="Pengaturan"
      subtitle="Preferensi pribadi, tampilan chat, & keamanan akun Anda."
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
