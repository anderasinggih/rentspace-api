import { AppShell } from "@/components/app-shell";
import { CustomersWorkspace } from "@/components/customers/customers-workspace";
import { requireAdminSession } from "@/lib/auth";
import { getCustomersOverviewData } from "@/lib/crm";
import { resolveInitialTheme } from "@/lib/theme";
import { listWaLabels } from "@/services/whatsapp.service";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const [session, initialTheme, initialCustomers, initialLabels] =
    await Promise.all([
      requireAdminSession(),
      resolveInitialTheme(),
      getCustomersOverviewData(),
      listWaLabels(),
    ]);

  return (
    <AppShell
      title="CRM Penyewa"
      subtitle="Data penyewa, riwayat transaksi, total belanja, & grup pelanggan."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <CustomersWorkspace
        initialCustomers={initialCustomers}
        initialLabels={initialLabels}
      />
    </AppShell>
  );
}
