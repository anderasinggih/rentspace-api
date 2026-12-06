import { AppShell } from "@/components/app-shell";
import { MonitoringWorkspace } from "@/components/monitoring/monitoring-workspace";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getMonitoringWorkspaceData } from "@/services/monitoring.service";

export const dynamic = "force-dynamic";

export default async function MonitoringPage() {
  const [session, initialTheme, initialData] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getMonitoringWorkspaceData({}),
  ]);

  return (
    <AppShell
      title="Monitoring"
      subtitle="Kalender jadwal unit & validasi order."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <MonitoringWorkspace initialData={initialData} />
    </AppShell>
  );
}
