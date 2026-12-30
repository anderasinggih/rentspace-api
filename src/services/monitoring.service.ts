import "server-only";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  customers,
  orders,
  orderStatuses,
  paymentMethods,
  promos,
  unitMaintenances,
  units,
} from "@/db/schema";

export async function getMonitoringWorkspaceData(params: {
  branchId?: number | null;
  allowedBranchIds?: number[] | null;
  monthKey?: string | null;
  anchorDate?: string | null;
}) {
  const now = new Date();
  const baseDate = params.anchorDate
    ? new Date(`${params.anchorDate}T00:00:00`)
    : now;
  const safeAnchor = Number.isNaN(baseDate.getTime()) ? now : baseDate;

  const monthMatch = params.monthKey?.match(/^(\d{4})-(\d{2})$/);
  const monthYear = monthMatch
    ? Number(monthMatch[1])
    : safeAnchor.getFullYear();
  const monthIndex = monthMatch
    ? Number(monthMatch[2]) - 1
    : safeAnchor.getMonth();

  const monthStart = new Date(monthYear, monthIndex, 1, 0, 0, 0, 0);
  const monthEnd = new Date(monthYear, monthIndex + 1, 0, 23, 59, 59, 999);

  const timelineStart = new Date(safeAnchor);
  timelineStart.setHours(0, 0, 0, 0);
  const timelineEnd = new Date(timelineStart);
  timelineEnd.setDate(timelineEnd.getDate() + 7);

  const windowStart = monthStart < timelineStart ? monthStart : timelineStart;
  const windowEnd = monthEnd > timelineEnd ? monthEnd : timelineEnd;

  const allowedSet = Array.isArray(params.allowedBranchIds)
    ? new Set(params.allowedBranchIds)
    : null;
  const effectiveBranchIds = params.branchId
    ? [params.branchId]
    : params.allowedBranchIds ?? null;

  const [
    branchRows,
    unitRows,
    statusRows,
    methodRows,
    customerRows,
    promoRows,
    maintenanceRows,
  ] = await Promise.all([
    db.select().from(branches).orderBy(asc(branches.id)),
    effectiveBranchIds && effectiveBranchIds.length === 0
      ? Promise.resolve([])
      : db.query.units.findMany({
          where: effectiveBranchIds
            ? inArray(units.branchId, effectiveBranchIds)
            : undefined,
          with: { branch: true, unitModel: true },
          orderBy: [asc(units.unitCode)],
        }),
    db.select().from(orderStatuses).orderBy(asc(orderStatuses.sortOrder)),
    db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .orderBy(asc(paymentMethods.sortOrder)),
    db.select().from(customers).orderBy(asc(customers.fullNameKtp)),
    db.select().from(promos).where(eq(promos.isActive, true)),
    db.query.unitMaintenances.findMany({
      where: and(
        eq(unitMaintenances.isResolved, false),
        lt(unitMaintenances.startAt, windowEnd),
        gt(unitMaintenances.endAt, windowStart)
      ),
      with: { unit: true },
    }),
  ]);

  const scopedBranches = allowedSet
    ? branchRows.filter((b) => allowedSet.has(b.id))
    : branchRows;

  const scopedMaintenances = effectiveBranchIds
    ? maintenanceRows.filter((m) =>
        effectiveBranchIds.includes(m.unit.branchId)
      )
    : maintenanceRows;

  const activeStatusIds = statusRows
    .filter((status) => !status.isFinal)
    .map((status) => status.id);

  const runningOrderRows =
    activeStatusIds.length === 0 ||
    (effectiveBranchIds && effectiveBranchIds.length === 0)
      ? []
      : await db.query.orders.findMany({
          where: effectiveBranchIds
            ? and(
                inArray(orders.branchId, effectiveBranchIds),
                inArray(orders.statusId, activeStatusIds)
              )
            : inArray(orders.statusId, activeStatusIds),
          with: {
            customer: true,
            branch: true,
            status: true,
            promo: true,
            promoUsages: true,
            items: {
              with: {
                unit: { with: { unitModel: true } },
              },
            },
            payments: {
              with: { paymentMethod: true },
            },
            histories: true,
          },
          orderBy: [asc(orders.startAt)],
        });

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
    branches: scopedBranches,
    units: unitRows,
    statuses: statusRows,
    paymentMethods: methodRows,
    customers: customerRows,
    promos: promoRows,
    runningOrders: runningOrderRows,
    orders: calendarOrders,
    maintenances: scopedMaintenances,
  };
}
