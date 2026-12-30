import { AppShell } from "@/components/app-shell";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getDashboardOverviewData } from "@/services/dashboard.service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { user, allowed } = await requirePagePermission("dashboard.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Dashboard"
        subtitle="Analitik arus kas, profit pembayaran, dan operasional."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const initialData = await getDashboardOverviewData({
    timeframe: user.preferences.defaultDashboardTimeframe,
    branchId: user.preferences.defaultBranchId,
    allowedBranchIds: user.allowedBranchIds,
  });

  return (
    <AppShell
      title="Dashboard"
      subtitle="Analitik arus kas, profit pembayaran, dan operasional."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <DashboardWorkspace
        initialData={initialData}
        canWriteFinance={hasPermission(user.permissions, "finance.write")}
      />
    </AppShell>
  );
}
