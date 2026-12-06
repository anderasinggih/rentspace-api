import { AppShell } from "@/components/app-shell";
import { UnitsWorkspace } from "@/components/units/units-workspace";
import { requireAdminSession } from "@/lib/auth";
import { getUnitsOverviewData } from "@/lib/inventory";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function UnitsPage() {
  const [session, initialTheme, initialData] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getUnitsOverviewData(),
  ]);

  return (
    <AppShell
      title="Unit & Cabang"
      subtitle="Kelola stok unit fisik, model, tarif durasi custom, lokasi cabang, dan maintenance."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <UnitsWorkspace initialData={initialData} />
    </AppShell>
  );
}
