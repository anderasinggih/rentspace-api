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
      title="Monitoring Operasional"
      subtitle="Kalender okupansi, timeline unit per cabang, dan proses validasi karyawan."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <MonitoringWorkspace initialData={initialData} />
    </AppShell>
  );
}
