import { AppShell } from "@/components/app-shell";
import { CustomersWorkspace } from "@/components/customers/customers-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { getCustomersOverviewData } from "@/lib/crm";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { listCrmStatuses } from "@/services/crm-config.service";
import { listWaLabels } from "@/services/whatsapp.service";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const { user, allowed } = await requirePagePermission("customers.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="CRM Penyewa"
        subtitle="Data penyewa, peringkat level, status CRM, & grup pelanggan."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const [initialCustomers, initialLabels, initialStatuses] = await Promise.all([
    getCustomersOverviewData(),
    listWaLabels(),
    listCrmStatuses(false),
  ]);

  return (
    <AppShell
      title="CRM Penyewa"
      subtitle="Data penyewa, peringkat level, status CRM, & grup pelanggan."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <CustomersWorkspace
        initialCustomers={initialCustomers}
        initialLabels={initialLabels}
        initialStatuses={initialStatuses}
        canWrite={hasPermission(user.permissions, "customers.write")}
      />
    </AppShell>
  );
}
