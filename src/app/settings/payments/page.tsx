import { AppShell } from "@/components/app-shell";
import { PaymentsSettingsPanel } from "@/components/settings/payments-settings-panel";
import { SettingsTabsNav } from "@/components/settings/settings-tabs-nav";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getPaymentsSettingsData } from "@/services/qris-settings.service";

export const dynamic = "force-dynamic";

export default async function SettingsPaymentsPage() {
  const { user, allowed } = await requirePagePermission("settings.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Pengaturan"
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

  const data = await getPaymentsSettingsData();

  return (
    <AppShell
      title="Pengaturan"
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <SettingsTabsNav permissions={user.permissions} />
      <PaymentsSettingsPanel
        initialMethods={data.methods}
        initialStaticQris={data.staticQris}
        initialStaticQrisError={data.staticQrisError}
        initialOcrAutoValidate={data.ocrAutoValidate}
        initialOcrMaxAutoAmount={data.ocrMaxAutoAmount}
      />
    </AppShell>
  );
}
