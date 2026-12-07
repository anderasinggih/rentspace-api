import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { OrdersWorkspace } from "@/components/orders/orders-workspace";
import { AccessDeniedView } from "@/components/ui/access-denied";
import { db } from "@/db";
import { branches, customers, promos, units } from "@/db/schema";
import { requirePagePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { resolveInitialTheme } from "@/lib/theme";
import { listOrdersWithRelations } from "@/services/order.service";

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
        subtitle="Daftar order, edit jadwal, dan invoice."
        adminName={user.displayName}
        roleName={user.roleName}
        permissions={user.permissions}
        initialTheme={initialTheme}
      >
        <AccessDeniedView />
      </AppShell>
    );
  }

  const [orderData, customerList, branchList, unitList, promoList] =
    await Promise.all([
      listOrdersWithRelations(),
      db.select().from(customers).orderBy(asc(customers.fullNameKtp)),
      db.select().from(branches).orderBy(asc(branches.id)),
      db.query.units.findMany({
        with: { unitModel: true },
        orderBy: [asc(units.unitCode)],
      }),
      db.select().from(promos).where(eq(promos.isActive, true)),
    ]);

  return (
    <AppShell
      title="Transaksi"
      subtitle="Daftar order, edit jadwal, dan invoice."
      adminName={user.displayName}
      roleName={user.roleName}
      permissions={user.permissions}
      initialTheme={initialTheme}
    >
      <OrdersWorkspace
        initialOrders={orderData.orders}
        statuses={orderData.statuses}
        paymentMethods={orderData.paymentMethods}
        customers={customerList}
        branches={branchList}
        units={unitList}
        promos={promoList}
        canWrite={hasPermission(user.permissions, "orders.write")}
        canProcess={hasPermission(user.permissions, "orders.process")}
      />
    </AppShell>
  );
}
