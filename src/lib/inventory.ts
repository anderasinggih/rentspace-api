import "server-only";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  unitCategories,
  unitMaintenances,
  unitModels,
  unitPricingTiers,
  units,
} from "@/db/schema";

export async function getUnitsOverviewData() {
  const [branchRows, categoryRows, modelRows, tierRows, unitRows, maintenanceRows] =
    await Promise.all([
      db.query.branches.findMany({
        with: { location: true },
        orderBy: [asc(branches.id)],
      }),
      db.select().from(unitCategories).orderBy(asc(unitCategories.sortOrder)),
      db.query.unitModels.findMany({
        with: { category: true, pricingTiers: true },
        orderBy: [asc(unitModels.brand), asc(unitModels.name)],
      }),
      db
        .select()
        .from(unitPricingTiers)
        .orderBy(asc(unitPricingTiers.unitModelId), asc(unitPricingTiers.durationHours)),
      db.query.units.findMany({
        with: {
          branch: true,
          unitModel: { with: { category: true } },
        },
        orderBy: [asc(units.unitCode)],
      }),
      db.query.unitMaintenances.findMany({
        with: {
          unit: { with: { branch: true, unitModel: true } },
        },
        orderBy: [desc(unitMaintenances.startAt)],
      }),
    ]);

  return {
    branches: branchRows,
    categories: categoryRows,
    models: modelRows,
    tiers: tierRows,
    units: unitRows,
    maintenances: maintenanceRows,
  };
}
