import { AppShell } from "@/components/app-shell";
import { FinanceWorkspace } from "@/components/finance/finance-workspace";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { getFinanceOverviewData } from "@/services/finance.service";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const [session, initialTheme, initialData] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getFinanceOverviewData(),
  ]);

  return (
    <AppShell
      title="Keuangan"
      subtitle="Buku kas cabang & ekspor CSV."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <FinanceWorkspace initialData={initialData} />
    </AppShell>
  );
}
