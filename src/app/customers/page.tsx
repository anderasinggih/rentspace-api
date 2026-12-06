import { AppShell } from "@/components/app-shell";
import { CustomersWorkspace } from "@/components/customers/customers-workspace";
import { requireAdminSession } from "@/lib/auth";
import { getCustomersOverviewData } from "@/lib/crm";
import { resolveInitialTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const [session, initialTheme, initialCustomers] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
    getCustomersOverviewData(),
  ]);

  return (
    <AppShell
      title="CRM Penyewa"
      subtitle="Data penyewa wajib KTP, alamat, email, dan nomor telepon 08..."
      adminName={session.displayName}
      initialTheme={initialTheme}
    >
      <CustomersWorkspace initialCustomers={initialCustomers} />
    </AppShell>
  );
}
