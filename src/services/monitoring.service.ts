import "server-only";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  orders,
  orderStatuses,
  paymentMethods,
  unitMaintenances,
  units,
} from "@/db/schema";
import {
  hydrateMaintenances,
  hydrateOrders,
  hydrateUnits,
} from "./db-hydrate.service";

export async function getMonitoringWorkspaceData(params: {
  branchId?: number | null;
  allowedBranchIds?: number[] | null;
  monthKey?: string | null;
  anchorDate?: string | null;
  daysCount?: number | null;
}) {
  const now = new Date();
  const baseDate = params.anchorDate
    ? new Date(`${params.anchorDate}T00:00:00`)
    : now;
  const safeAnchor = Number.isNaN(baseDate.getTime()) ? now : baseDate;
  const daysCount =
    params.daysCount === 7 || params.daysCount === 14 || params.daysCount === 30
      ? params.daysCount
      : 14;

  const monthMatch = params.monthKey?.match(/^(\d{4})-(\d{2})$/);
  const monthYear = monthMatch
    ? Number(monthMatch[1])
    : safeAnchor.getFullYear();
  const monthIndex = monthMatch
    ? Number(monthMatch[2]) - 1
    : safeAnchor.getMonth();

  const timelineStart = new Date(safeAnchor);
  timelineStart.setHours(0, 0, 0, 0);
  const timelineEnd = new Date(timelineStart);
  timelineEnd.setDate(timelineEnd.getDate() + daysCount);

  const windowStart = timelineStart;
  const windowEnd = timelineEnd;

  const allowedSet = Array.isArray(params.allowedBranchIds)
    ? new Set(params.allowedBranchIds)
    : null;
  const effectiveBranchIds = params.branchId
    ? [params.branchId]
    : params.allowedBranchIds ?? null;
  const emptyBranchScope =
    effectiveBranchIds !== null && effectiveBranchIds.length === 0;

  const [branchRows, unitRows, methodRows, maintenanceRows, runningOrderRows] =
    await Promise.all([
      db.select().from(branches).orderBy(asc(branches.id)),
      emptyBranchScope
        ? Promise.resolve([])
        : db
            .select()
            .from(units)
            .where(
              effectiveBranchIds
                ? inArray(units.branchId, effectiveBranchIds)
                : undefined
            )
            .orderBy(asc(units.unitCode))
            .then((rows) => hydrateUnits(rows, { includeTiers: false })),
      db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.isActive, true))
        .orderBy(asc(paymentMethods.sortOrder)),
      emptyBranchScope
        ? Promise.resolve([])
        : db
            .select()
            .from(unitMaintenances)
            .where(
              and(
                eq(unitMaintenances.isResolved, false),
                lt(unitMaintenances.startAt, windowEnd),
                gt(unitMaintenances.endAt, windowStart)
              )
            )
            .then(hydrateMaintenances),
      emptyBranchScope
        ? Promise.resolve([])
        : db
            .select({ order: orders })
            .from(orders)
            .innerJoin(orderStatuses, eq(orders.statusId, orderStatuses.id))
            .where(
              effectiveBranchIds
                ? and(
                    inArray(orders.branchId, effectiveBranchIds),
                    eq(orderStatuses.isFinal, false)
                  )
                : eq(orderStatuses.isFinal, false)
            )
            .orderBy(asc(orders.startAt))
            .then((rows) =>
              hydrateOrders(
                rows.map((r) => r.order),
                {
                  includeBranchLocations: false,
                  includeUnitTiers: false,
                }
              )
            ),
    ]);

  const scopedBranches = allowedSet
    ? branchRows.filter((b) => allowedSet.has(b.id))
    : branchRows;

  const scopedMaintenances = effectiveBranchIds
    ? maintenanceRows.filter((m) =>
        effectiveBranchIds.includes(m.unit.branchId)
      )
    : maintenanceRows;

  const calendarOrders = runningOrderRows.filter((order) => {
    const startMs = new Date(order.startAt).getTime();
    const endMs = new Date(order.endAt).getTime();
    return startMs < windowEnd.getTime() && endMs > windowStart.getTime();
  });

  return {
    generatedAt: now.toISOString(),
    selectedBranchId: params.branchId ?? null,
    monthKey: `${monthYear}-${String(monthIndex + 1).padStart(2, "0")}`,
    anchorDate: `${timelineStart.getFullYear()}-${String(timelineStart.getMonth() + 1).padStart(2, "0")}-${String(timelineStart.getDate()).padStart(2, "0")}`,
    daysCount,
    branches: scopedBranches,
    units: unitRows,
    paymentMethods: methodRows,
    runningOrders: runningOrderRows,
    orders: calendarOrders,
    maintenances: scopedMaintenances,
  };
}
