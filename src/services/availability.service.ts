import "server-only";
import { and, asc, eq, gt, inArray, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { formatDateTimeId } from "@/lib/format";
import {
  orderItems,
  orders,
  orderStatuses,
  unitMaintenances,
  units,
} from "@/db/schema";

export type DbClient = typeof db;
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = DbClient | DbTransaction;

export function hasTimeOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export async function assertUnitsAvailable(
  executor: DbExecutor,
  input: {
    unitIds: number[];
    branchId: number;
    startAt: Date;
    endAt: Date;
    excludeOrderId?: number;
  }
): Promise<void> {
  if (input.unitIds.length === 0) {
    throw new Error("Minimal 1 unit wajib dipilih.");
  }
  if (input.endAt <= input.startAt) {
    throw new Error("Waktu selesai sewa harus setelah waktu mulai.");
  }

  const unitRows = await executor
    .select()
    .from(units)
    .where(inArray(units.id, input.unitIds))
    .orderBy(asc(units.id))
    .for("update");

  if (unitRows.length !== input.unitIds.length) {
    throw new Error("Sebagian unit yang dipilih tidak ditemukan.");
  }

  for (const unit of unitRows) {
    if (unit.branchId !== input.branchId) {
      throw new Error(`Unit ${unit.unitCode} tidak berada pada cabang yang dipilih.`);
    }
    if (unit.operationalStatus !== "available") {
      throw new Error(
        `Unit ${unit.unitCode} berstatus ${unit.operationalStatus} dan tidak tersedia.`
      );
    }
  }

  const maintenanceConflicts = await executor
    .select({
      unitCode: units.unitCode,
      title: unitMaintenances.title,
    })
    .from(unitMaintenances)
    .innerJoin(units, eq(unitMaintenances.unitId, units.id))
    .where(
      and(
        inArray(unitMaintenances.unitId, input.unitIds),
        eq(unitMaintenances.isResolved, false),
        lt(unitMaintenances.startAt, input.endAt),
        gt(unitMaintenances.endAt, input.startAt)
      )
    )
    .limit(1);

  if (maintenanceConflicts.length > 0) {
    throw new Error(
      `Unit ${maintenanceConflicts[0].unitCode} sedang terjadwal maintenance (${maintenanceConflicts[0].title}).`
    );
  }

  const orderConditions = [
    inArray(orderItems.unitId, input.unitIds),
    eq(orderStatuses.blocksSchedule, true),
    lt(orders.startAt, input.endAt),
    gt(orders.endAt, input.startAt),
  ];
  if (input.excludeOrderId !== undefined) {
    orderConditions.push(ne(orders.id, input.excludeOrderId));
  }

  const orderConflicts = await executor
    .select({
      bookingCode: orders.bookingCode,
      startAt: orders.startAt,
      endAt: orders.endAt,
      unitCode: units.unitCode,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(orderStatuses, eq(orders.statusId, orderStatuses.id))
    .innerJoin(units, eq(orderItems.unitId, units.id))
    .where(and(...orderConditions))
    .limit(1);

  if (orderConflicts.length > 0) {
    const c = orderConflicts[0];
    throw new Error(
      `Unit ${c.unitCode} sudah dibooking (${c.bookingCode}) pada ${formatDateTimeId(c.startAt)} – ${formatDateTimeId(c.endAt)}. Pilih jam lain atau unit lain.`
    );
  }
}

export async function findBusyUnitIds(
  executor: DbExecutor,
  input: {
    unitIds: number[];
    startAt: Date;
    endAt: Date;
  }
): Promise<Set<number>> {
  if (input.unitIds.length === 0) {
    return new Set();
  }

  const [maintConflicts, orderConflicts] = await Promise.all([
    executor
      .select({ unitId: unitMaintenances.unitId })
      .from(unitMaintenances)
      .where(
        and(
          inArray(unitMaintenances.unitId, input.unitIds),
          eq(unitMaintenances.isResolved, false),
          lt(unitMaintenances.startAt, input.endAt),
          gt(unitMaintenances.endAt, input.startAt)
        )
      ),
    executor
      .select({ unitId: orderItems.unitId })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .innerJoin(orderStatuses, eq(orders.statusId, orderStatuses.id))
      .where(
        and(
          inArray(orderItems.unitId, input.unitIds),
          eq(orderStatuses.blocksSchedule, true),
          lt(orders.startAt, input.endAt),
          gt(orders.endAt, input.startAt)
        )
      ),
  ]);

  return new Set([
    ...maintConflicts.map((row) => row.unitId),
    ...orderConflicts.map((row) => row.unitId),
  ]);
}
