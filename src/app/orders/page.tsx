import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { OrdersWorkspace } from "@/components/orders/orders-workspace";
import { db } from "@/db";
import { branches, customers, promos, units } from "@/db/schema";
import { requireAdminSession } from "@/lib/auth";
import { resolveInitialTheme } from "@/lib/theme";
import { listOrdersWithRelations } from "@/services/order.service";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const [
    session,
    initialTheme,
    orderData,
    customerList,
    branchList,
    unitList,
    promoList,
  ] = await Promise.all([
    requireAdminSession(),
    resolveInitialTheme(),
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
      title="Transaksi & Order"
      subtitle="Buat order, edit jadwal & unit, kelola snapshot voucher, dan audit perubahan."
      adminName={session.displayName}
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
      />
    </AppShell>
  );
}
