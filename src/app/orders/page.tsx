import { AppShell } from "@/components/app-shell";
import { OrdersWorkspace } from "@/components/orders/orders-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getOrdersWorkspaceData } from "@/services/order.service";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const { user, allowed } = await requirePagePermission("orders.view");
  const initialTheme = await resolveInitialTheme(
    user.preferences.themePreference
  );

  if (!allowed) {
    return (
      <AppShell
        title="Transaksi"
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const data = await getOrdersWorkspaceData(user.allowedBranchIds);

  return (
    <AppShell
      title="Transaksi"
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <OrdersWorkspace
        initialOrders={data.orders}
        statuses={data.statuses}
        paymentMethods={data.paymentMethods}
        customers={data.customers}
        branches={data.branches}
        units={data.units}
        promos={data.promos}
        rentalPurposes={data.rentalPurposes}
        canWrite={hasPermission(user.permissions, "orders.write")}
        canProcess={hasPermission(user.permissions, "orders.process")}
      />
    </AppShell>
  );
}
