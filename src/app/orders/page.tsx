import { AppShell } from "@/components/app-shell";
import { OrdersWorkspace } from "@/components/orders/orders-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { getOrdersWorkspaceData } from "@/services/order.service";

export const dynamic = "force-dynamic";

interface OrdersPageProps {
  searchParams: Promise<{
    create?: string;
    branchId?: string;
    unitId?: string;
    date?: string;
  }>;
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const [params, { user, allowed }] = await Promise.all([
    searchParams,
    requirePagePermission("orders.view"),
  ]);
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
  const canWrite = hasPermission(user.permissions, "orders.write");
  const parsedBranchId = params.branchId ? Number(params.branchId) : null;
  const parsedUnitId = params.unitId ? Number(params.unitId) : null;
  const validDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : null;

  const initialCreateDraft =
    canWrite && (params.create === "1" || parsedUnitId !== null)
      ? {
          branchId:
            parsedBranchId && Number.isInteger(parsedBranchId)
              ? parsedBranchId
              : null,
          unitId:
            parsedUnitId && Number.isInteger(parsedUnitId)
              ? parsedUnitId
              : null,
          date: validDate,
        }
      : null;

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
        initialCreateDraft={initialCreateDraft}
        canWrite={canWrite}
        canWriteCustomer={hasPermission(user.permissions, "customers.write")}
        canProcess={hasPermission(user.permissions, "orders.process")}
      />
    </AppShell>
  );
}
