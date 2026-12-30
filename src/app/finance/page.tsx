import { AppShell } from "@/components/app-shell";
import { FinanceWorkspace } from "@/components/finance/finance-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getFinanceOverviewData } from "@/services/finance.service";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const { user, allowed } = await requirePagePermission("finance.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Keuangan"
        subtitle="Buku kas cabang & ekspor CSV."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const initialData = await getFinanceOverviewData({
    branchId: user.preferences.defaultBranchId ?? undefined,
    allowedBranchIds: user.allowedBranchIds,
  });

  return (
    <AppShell
      title="Keuangan"
      subtitle="Buku kas cabang & ekspor CSV."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <FinanceWorkspace
        initialData={initialData}
        canWrite={hasPermission(user.permissions, "finance.write")}
        canExport={hasPermission(user.permissions, "finance.view")}
      />
    </AppShell>
  );
}
