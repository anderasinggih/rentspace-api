import { AppShell } from "@/components/app-shell";
import { MonitoringWorkspace } from "@/components/monitoring/monitoring-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getMonitoringWorkspaceData } from "@/services/monitoring.service";

export const dynamic = "force-dynamic";

export default async function MonitoringPage() {
  const { user, allowed } = await requirePagePermission("monitoring.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Monitoring"
        subtitle="Kalender jadwal unit & validasi order."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const initialData = await getMonitoringWorkspaceData({
    branchId: user.preferences.defaultBranchId,
    allowedBranchIds: user.allowedBranchIds,
  });

  return (
    <AppShell
      title="Monitoring"
      subtitle="Kalender jadwal unit & validasi order."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <MonitoringWorkspace
        initialData={initialData}
        canProcess={hasPermission(user.permissions, "orders.process")}
      />
    </AppShell>
  );
}
