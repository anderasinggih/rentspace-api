import "server-only";
import { asc, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  customers,
  orders,
  promoUsages,
  promos,
  unitModels,
} from "@/db/schema";

export async function getCustomersOverviewData() {
  const [customerRows, orderStats] = await Promise.all([
    db.select().from(customers).orderBy(desc(customers.id)),
    db
      .select({
        customerId: orders.customerId,
        orderCount: sql<number>`count(*)`,
        totalSpent: sql<number>`coalesce(sum(${orders.totalAmount}), 0)`,
      })
      .from(orders)
      .groupBy(orders.customerId),
  ]);

  const statsMap = new Map(
    orderStats.map((row) => [
      row.customerId,
      {
        orderCount: Number(row.orderCount),
        totalSpent: Number(row.totalSpent),
      },
    ])
  );

  return customerRows.map((customer) => ({
    ...customer,
    orderCount: statsMap.get(customer.id)?.orderCount ?? 0,
    totalSpent: statsMap.get(customer.id)?.totalSpent ?? 0,
  }));
}

export async function getPromosOverviewData() {
  const [promoRows, usageStats, branchRows, modelRows] = await Promise.all([
    db.query.promos.findMany({
      with: {
        scopes: {
          with: {
            branch: true,
            unitModel: true,
          },
        },
      },
      orderBy: [desc(promos.id)],
    }),
    db
      .select({
        promoId: promoUsages.promoId,
        totalDiscountGiven: sql<number>`coalesce(sum(${promoUsages.discountAmount}), 0)`,
        usageRowsCount: sql<number>`count(*)`,
      })
      .from(promoUsages)
      .groupBy(promoUsages.promoId),
    db.select().from(branches).orderBy(asc(branches.id)),
    db.select().from(unitModels).orderBy(asc(unitModels.brand), asc(unitModels.name)),
  ]);

  const usageMap = new Map(
    usageStats.map((row) => [
      row.promoId,
      {
        totalDiscountGiven: Number(row.totalDiscountGiven),
        usageRowsCount: Number(row.usageRowsCount),
      },
    ])
  );

  return {
    promos: promoRows.map((promo) => ({
      ...promo,
      totalDiscountGiven: usageMap.get(promo.id)?.totalDiscountGiven ?? 0,
      hasHistoricalUsage:
        promo.usageCount > 0 || (usageMap.get(promo.id)?.usageRowsCount ?? 0) > 0,
    })),
    branches: branchRows,
    models: modelRows,
  };
}
