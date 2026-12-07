import { AppShell } from "@/components/app-shell";
import { DashboardWorkspace } from "@/components/dashboard/dashboard-workspace";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getDashboardOverviewData } from "@/services/dashboard.service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [session, initialTheme, initialData] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getDashboardOverviewData({ timeframe: "30d" }),
  ]);

  return (
    <AppShell
      title="Dashboard"
      subtitle="Analitik arus kas, profit pembayaran, dan operasional."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <DashboardWorkspace initialData={initialData} />
    </AppShell>
  );
}
