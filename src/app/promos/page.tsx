import { AppShell } from "@/components/app-shell";
import { PromosWorkspace } from "@/components/promos/promos-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { getPromosOverviewData } from "@/services/promo.service";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function PromosPage() {
  const { user, allowed } = await requirePagePermission("promos.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Promo"
        subtitle="Kode voucher & aturan diskon."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const data = await getPromosOverviewData();

  return (
    <AppShell
      title="Promo"
      subtitle="Kode voucher & aturan diskon."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <PromosWorkspace
        initialPromos={data.promos}
        branches={data.branches}
        models={data.models}
        canWrite={hasPermission(user.permissions, "promos.write")}
      />
    </AppShell>
  );
}
