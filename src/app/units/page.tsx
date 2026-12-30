import { AppShell } from "@/components/app-shell";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { UnitsWorkspace } from "@/components/units/units-workspace";
import { requirePagePermission } from "@/lib/auth";
import { getUnitsOverviewData } from "@/services/inventory.service";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function UnitsPage() {
  const { user, allowed } = await requirePagePermission("units.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Unit & Cabang"
        subtitle="Stok unit, model, tarif, dan cabang."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const initialData = await getUnitsOverviewData(user.allowedBranchIds);

  return (
    <AppShell
      title="Unit & Cabang"
      subtitle="Stok unit, model, tarif, dan cabang."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <UnitsWorkspace initialData={initialData} />
    </AppShell>
  );
}
