import "server-only";
import { and, asc, eq, gte, inArray, lte, or } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  customers,
  financialTransactions,
  payments,
  promos,
  rentalPurposes,
  units,
  waConversations,
} from "@/db/schema";
import type { CrmStatusTone } from "@/lib/crm-level";
import {
  aggregateCashflowMetrics,
  getTimeframeDaySpan,
  parseDashboardTimeframe,
  type CashLedgerRecord,
  type DashboardPeriodSummary,
  type DashboardTimeframe,
} from "@/lib/dashboard-metrics";
import {
  aggregatePurposeAnalytics,
  type PurposeAnalyticsRow,
} from "@/lib/rental-purpose";
import { getRequiredSetting } from "@/lib/settings";

export interface DashboardOperationsSnapshot {
  totalUnits: number;
  availableUnits: number;
  rentedUnits: number;
  maintenanceUnits: number;
  utilizationPercent: number;
  activeReceivablesAmount: number;
  unpaidOrderCount: number;
  pickupsToday: number;
  returnsToday: number;
  overdueOrders: number;
  totalCustomers: number;
  unreadWaMessages: number;
  humanTakeoverChats: number;
  activePromoCount: number;
}

export interface DashboardTopModelItem {
  modelId: number;
  modelName: string;
  paidOrders: number;
  revenueAmount: number;
}

export interface DashboardOverviewData {
  timeframe: DashboardTimeframe;
  startDate: string;
  endDate: string;
  branchId: number | null;
  timeZone: string;
  generatedAt: string;
  period: DashboardPeriodSummary;
  operations: DashboardOperationsSnapshot;
  topModels: DashboardTopModelItem[];
  purposeAnalytics: {
    totalTaggedOrders: number;
    totalUntaggedOrders: number;
    totalRevenue: number;
    rows: PurposeAnalyticsRow[];
  };
  branches: Array<{ id: number; name: string; code: string }>;
  activePromos: Array<{
    id: number;
    code: string;
    name: string;
    usageCount: number;
    usageLimit: number | null;
  }>;
}

function getLocalDateKey(date: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

export async function getDashboardOverviewData(input?: {
  timeframe?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  branchId?: number | null;
  allowedBranchIds?: number[] | null;
}): Promise<DashboardOverviewData> {
  const timeframe = parseDashboardTimeframe(input?.timeframe);
  const allowedSet =
    Array.isArray(input?.allowedBranchIds)
      ? new Set(input.allowedBranchIds)
      : null;
  const branchId =
    input?.branchId && Number.isInteger(input.branchId) && input.branchId > 0
      ? input.branchId
      : null;

  const now = new Date();
  const timeZone = await getRequiredSetting("timezone");
  const customRange =
    timeframe === "custom"
      ? { startDate: input?.startDate, endDate: input?.endDate }
      : undefined;
  const span = getTimeframeDaySpan(timeframe, now, timeZone, customRange);

  const [
    branchRows,
    ledgerRows,
    unitRows,
    allOrders,
    customerRows,
    conversationRows,
    activePromoRows,
    purposeRows,
  ] = await Promise.all([
    db
      .select({
        id: branches.id,
        name: branches.name,
        code: branches.code,
        isActive: branches.isActive,
      })
      .from(branches)
      .orderBy(asc(branches.id)),
    db.query.financialTransactions.findMany({
      where: or(
        and(
          gte(financialTransactions.transactionDate, span.queryStartUtc),
          lte(financialTransactions.transactionDate, span.queryEndUtc)
        ),
        inArray(
          financialTransactions.paymentId,
          db
            .select({ id: payments.id })
            .from(payments)
            .where(
              and(
                gte(payments.paidAt, span.queryStartUtc),
                lte(payments.paidAt, span.queryEndUtc)
              )
            )
        )
      ),
      with: {
        branch: true,
        financialCategory: true,
        payment: {
          with: {
            paymentMethod: true,
          },
        },
      },
    }),
    db
      .select({
        id: units.id,
        branchId: units.branchId,
        operationalStatus: units.operationalStatus,
      })
      .from(units),
    db.query.orders.findMany({
      with: {
        status: true,
        items: {
          with: {
            unit: {
              with: {
                unitModel: true,
              },
            },
          },
        },
      },
    }),
    db.select({ id: customers.id }).from(customers),
    db
      .select({
        unreadCount: waConversations.unreadCount,
        mode: waConversations.mode,
        branchId: waConversations.branchId,
      })
      .from(waConversations),
    db
      .select({
        id: promos.id,
        code: promos.code,
        name: promos.name,
        usageCount: promos.usageCount,
        usageLimit: promos.usageLimit,
      })
      .from(promos)
      .where(eq(promos.isActive, true))
      .orderBy(asc(promos.id)),
    db
      .select()
      .from(rentalPurposes)
      .orderBy(asc(rentalPurposes.sortOrder), asc(rentalPurposes.id)),
  ]);

  const scopedBranchRows = allowedSet
    ? branchRows.filter((b) => allowedSet.has(b.id))
    : branchRows;

  const isAllowedBranch = (id: number): boolean => {
    if (allowedSet && !allowedSet.has(id)) {
      return false;
    }
    if (branchId && id !== branchId) {
      return false;
    }
    return true;
  };

  const records: CashLedgerRecord[] = ledgerRows
    .filter((row) => isAllowedBranch(row.branchId))
    .map((row) => ({
      effectiveAt: row.payment?.paidAt ?? row.transactionDate,
      direction: row.direction,
      amount: row.amount,
      branchId: row.branchId,
      branchName: row.branch.name,
      paymentId: row.paymentId,
      orderId: row.orderId,
      paymentMethodName: row.payment?.paymentMethod?.name ?? null,
      paymentType: row.payment?.paymentType ?? null,
      categoryCode: row.financialCategory.code,
    }));

  const period = aggregateCashflowMetrics({
    records,
    branches: scopedBranchRows.map((b) => ({ id: b.id, name: b.name })),
    timeframe,
    timeZone,
    now,
    branchId,
    customRange,
  });

  const filteredUnits = unitRows.filter((u) => isAllowedBranch(u.branchId));
  const filteredOrders = allOrders.filter((o) => isAllowedBranch(o.branchId));

  const todayKey = getLocalDateKey(now, timeZone);

  const rentedUnitIds = new Set<number>();
  let activeReceivablesAmount = 0;
  let unpaidOrderCount = 0;
  let pickupsToday = 0;
  let returnsToday = 0;
  let overdueOrders = 0;

  const orderById = new Map(filteredOrders.map((o) => [o.id, o]));

  for (const order of filteredOrders) {
    const code = order.status.code;
    if (code === "cancel") {
      continue;
    }

    const remaining = Math.max(0, order.totalAmount - order.paidAmount);
    if (remaining > 0) {
      activeReceivablesAmount += remaining;
      unpaidOrderCount += 1;
    }

    if (code === "rent") {
      for (const item of order.items) {
        rentedUnitIds.add(item.unitId);
      }
      if (getLocalDateKey(order.endAt, timeZone) === todayKey) {
        returnsToday += 1;
      }
      if (order.endAt.getTime() < now.getTime()) {
        overdueOrders += 1;
      }
    }

    if (
      (code === "pending" || code === "paid") &&
      getLocalDateKey(order.startAt, timeZone) === todayKey
    ) {
      pickupsToday += 1;
    }
  }

  const totalUnits = filteredUnits.length;
  const maintenanceUnits = filteredUnits.filter(
    (u) =>
      u.operationalStatus === "maintenance" || u.operationalStatus === "retired"
  ).length;
  const activeFleetUnits = Math.max(0, totalUnits - maintenanceUnits);
  const rentedUnits = rentedUnitIds.size;
  const availableUnits = Math.max(0, activeFleetUnits - rentedUnits);
  const utilizationPercent =
    activeFleetUnits > 0
      ? Math.min(100, Math.round((rentedUnits / activeFleetUnits) * 1000) / 10)
      : 0;

  const modelStatsMap = new Map<
    number,
    { modelId: number; modelName: string; orderIds: Set<number>; revenueAmount: number }
  >();
  const orderPeriodRevenue = new Map<number, number>();

  for (const record of records) {
    if (branchId && record.branchId !== branchId) {
      continue;
    }
    if (record.direction !== "income" || record.orderId === null) {
      continue;
    }
    const dayKey = getLocalDateKey(record.effectiveAt, timeZone);
    const [y, m, d] = dayKey.split("-").map(Number);
    const dayIdx = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
    if (dayIdx < span.currentStartDay || dayIdx > span.currentEndDay) {
      continue;
    }

    const order = orderById.get(record.orderId);
    if (!order || order.items.length === 0) {
      continue;
    }

    orderPeriodRevenue.set(
      order.id,
      (orderPeriodRevenue.get(order.id) ?? 0) + record.amount
    );

    const totalItemSubtotal = order.items.reduce(
      (sum, item) => sum + Math.max(0, item.subtotal),
      0
    );

    for (const item of order.items) {
      const model = item.unit.unitModel;
      const share =
        totalItemSubtotal > 0
          ? Math.round((record.amount * item.subtotal) / totalItemSubtotal)
          : Math.round(record.amount / order.items.length);
      const entry = modelStatsMap.get(model.id) ?? {
        modelId: model.id,
        modelName: model.name,
        orderIds: new Set<number>(),
        revenueAmount: 0,
      };
      entry.orderIds.add(order.id);
      entry.revenueAmount += share;
      modelStatsMap.set(model.id, entry);
    }
  }

  const topModels: DashboardTopModelItem[] = Array.from(modelStatsMap.values())
    .map((item) => ({
      modelId: item.modelId,
      modelName: item.modelName,
      paidOrders: item.orderIds.size,
      revenueAmount: item.revenueAmount,
    }))
    .sort((a, b) => b.revenueAmount - a.revenueAmount)
    .slice(0, 5);

  const scopedConversations = allowedSet
    ? conversationRows.filter(
        (row) => row.branchId === null || allowedSet.has(row.branchId)
      )
    : conversationRows;

  const unreadWaMessages = scopedConversations.reduce(
    (sum, row) => sum + row.unreadCount,
    0
  );
  const humanTakeoverChats = scopedConversations.filter(
    (row) => row.mode === "human_takeover"
  ).length;

  const purposeAnalytics = aggregatePurposeAnalytics(
    Array.from(orderPeriodRevenue.entries()).flatMap(([ordId, rev]) => {
      const ord = orderById.get(ordId);
      if (!ord) {
        return [];
      }
      return [
        {
          purposeCode: ord.rentalPurposeCode ?? null,
          revenue: rev,
          modelNames: ord.items.map((item) => item.unit.unitModel.name),
        },
      ];
    }),
    purposeRows.map((p) => ({
      code: p.code,
      label: p.label,
      colorTone: p.colorTone as CrmStatusTone,
    }))
  );

  return {
    timeframe,
    startDate: period.rangeStartDate,
    endDate: period.rangeEndDate,
    branchId,
    timeZone,
    generatedAt: now.toISOString(),
    period,
    operations: {
      totalUnits,
      availableUnits,
      rentedUnits,
      maintenanceUnits,
      utilizationPercent,
      activeReceivablesAmount,
      unpaidOrderCount,
      pickupsToday,
      returnsToday,
      overdueOrders,
      totalCustomers: customerRows.length,
      unreadWaMessages,
      humanTakeoverChats,
      activePromoCount: activePromoRows.length,
    },
    topModels,
    purposeAnalytics,
    branches: scopedBranchRows
      .filter((b) => b.isActive)
      .map((b) => ({ id: b.id, name: b.name, code: b.code })),
    activePromos: activePromoRows,
  };
}
