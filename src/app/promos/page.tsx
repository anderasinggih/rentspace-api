import { AppShell } from "@/components/app-shell";
import { PromosWorkspace } from "@/components/promos/promos-workspace";
import { requireAdminSession } from "@/lib/auth";
import { getPromosOverviewData } from "@/lib/crm";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function PromosPage() {
  const [session, initialTheme, data] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getPromosOverviewData(),
  ]);

  return (
    <AppShell
      title="Promo & Voucher"
      subtitle="Aturan voucher relasional dengan penguncian snapshot per transaksi."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <PromosWorkspace
        initialPromos={data.promos}
        branches={data.branches}
        models={data.models}
      />
    </AppShell>
  );
}
