import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  customers,
  financialCategories,
  financialTransactions,
  orders,
  promos,
  rentalPurposes,
  units,
  waConversations,
} from "@/db/schema";
import type { CrmStatusTone } from "@/lib/crm-level";
import {
  aggregateCashflowMetrics,
  computeDeltaPercent,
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
  pendingOrders: number;
  pendingRevenueAmount: number;
  unrealizedRevenueAmount: number;
  activeReceivablesAmount: number;
  unpaidOrderCount: number;
  periodDiscountsAmount: number;
  periodDiscountsDeltaPercent: number | null;
  todayRevenueAmount: number;
  todayRevenueDeltaPercent: number | null;
  todayOrdersCount: number;
  todayOrdersDeltaPercent: number | null;
  avgOrderValue: number;
  avgDurationHours: number;
  pickupsToday: number;
  returnsToday: number;
  overdueOrders: number;
  totalCustomers: number;
  unreadWaMessages: number;
  humanTakeoverChats: number;
  activePromoCount: number;
  isEndMonth: boolean;
}

export interface DashboardTopModelItem {
  modelId: number;
  modelName: string;
  paidOrders: number;
  revenueAmount: number;
}

export interface DashboardActiveRentalItem {
  id: number;
  bookingCode: string;
  customerFirstName: string;
  customerName: string;
  unitLabels: string[];
  statusCode: string;
  statusLabel: string;
  endAtLabel: string;
  isOverdue: boolean;
}

export interface DashboardTopTenantItem {
  customerId: number;
  name: string;
  phone: string;
  orderCount: number;
  totalSpent: number;
}

export interface DashboardTodayTransactionItem {
  id: number;
  bookingCode: string;
  timeLabel: string;
  customerFirstName: string;
  customerName: string;
  methodName: string;
  amount: number;
}

export interface DashboardBreakdownOrderItem {
  id: number;
  bookingCode: string;
  paidAtLabel: string;
  customerName: string;
  customerPhone: string;
  unitSummary: string;
  scheduleLabel: string;
  methodName: string;
  statusCode: string;
  statusLabel: string;
  totalAmount: number;
  paidAmount: number;
}

export interface DashboardHeatmapCell {
  dateKey: string;
  label: string;
  count: number;
  inYear: boolean;
}

export interface DashboardHeatmapWeek {
  weekKey: string;
  cells: DashboardHeatmapCell[];
}

export interface DashboardLedgerEntryItem {
  id: number;
  dateLabel: string;
  direction: "income" | "expense";
  amount: number;
  description: string;
  categoryName: string;
  branchCode: string;
  branchName: string;
  bookingCode: string | null;
}

export interface DashboardFinanceCategoryItem {
  id: number;
  code: string;
  name: string;
  direction: "income" | "expense";
}

export interface DashboardOverviewData {
  timeframe: DashboardTimeframe;
  startDate: string;
  endDate: string;
  branchId: number | null;
  timeZone: string;
  generatedAt: string;
  heatmapYear: number;
  availableYears: number[];
  heatmapWeeks: DashboardHeatmapWeek[];
  heatmapTotalOrders: number;
  period: DashboardPeriodSummary;
  operations: DashboardOperationsSnapshot;
  topModels: DashboardTopModelItem[];
  activeRentals: DashboardActiveRentalItem[];
  topTenants: DashboardTopTenantItem[];
  todayRealizedTransactions: DashboardTodayTransactionItem[];
  recentLedgerEntries: DashboardLedgerEntryItem[];
  breakdownOrders: DashboardBreakdownOrderItem[];
  purposeAnalytics: {
    totalTaggedOrders: number;
    totalUntaggedOrders: number;
    totalRevenue: number;
    rows: PurposeAnalyticsRow[];
  };
  branches: Array<{ id: number; name: string; code: string }>;
  financeCategories: DashboardFinanceCategoryItem[];
  activePromos: Array<{
    id: number;
    code: string;
    name: string;
    usageCount: number;
    usageLimit: number | null;
  }>;
}

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function getLocalDateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getLocalTimeHm(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function getLocalDateTimeShort(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function getLocalDayMonthTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function toDayIndexFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function buildHeatmapWeeks(
  year: number,
  dailyCounts: Map<string, number>
): { weeks: DashboardHeatmapWeek[]; totalOrders: number } {
  const jan1 = new Date(Date.UTC(year, 0, 1));
  const dec31 = new Date(Date.UTC(year, 11, 31));
  const startCursor = new Date(jan1.getTime() - jan1.getUTCDay() * 86_400_000);
  const endCursor = new Date(
    dec31.getTime() + (6 - dec31.getUTCDay()) * 86_400_000
  );

  const weeks: DashboardHeatmapWeek[] = [];
  let totalOrders = 0;

  let cursor = startCursor;
  let weekIdx = 0;
  while (cursor.getTime() <= endCursor.getTime()) {
    const cells: DashboardHeatmapCell[] = [];
    for (let dow = 0; dow < 7; dow += 1) {
      const y = cursor.getUTCFullYear();
      const m = cursor.getUTCMonth() + 1;
      const d = cursor.getUTCDate();
      const dateKey = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const inYear = y === year;
      const count = inYear ? (dailyCounts.get(dateKey) ?? 0) : 0;
      if (inYear) {
        totalOrders += count;
      }
      cells.push({
        dateKey,
        label: `${d} ${SHORT_MONTHS_ID[m - 1] ?? ""} ${y}`,
        count,
        inYear,
      });
      cursor = new Date(cursor.getTime() + 86_400_000);
    }
    weeks.push({
      weekKey: `${year}-w${weekIdx}`,
      cells,
    });
    weekIdx += 1;
  }

  return { weeks, totalOrders };
}

export async function getDashboardOverviewData(input?: {
  timeframe?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  branchId?: number | null;
  heatmapYear?: number | null;
  allowedBranchIds?: number[] | null;
}): Promise<DashboardOverviewData> {
  const timeframe = parseDashboardTimeframe(input?.timeframe);
  const allowedSet = Array.isArray(input?.allowedBranchIds)
    ? new Set(input.allowedBranchIds)
    : null;
  const branchId =
    input?.branchId && Number.isInteger(input.branchId) && input.branchId > 0
      ? input.branchId
      : null;

  const now = new Date();
  const timeZone = await getRequiredSetting("timezone");
  const todayKey = getLocalDateKey(now, timeZone);
  const [todayYear, todayMonth, todayDay] = todayKey.split("-").map(Number);
  const todayIdx = toDayIndexFromKey(todayKey);
  const yesterdayIdx = todayIdx - 1;
  const daysInMonth = new Date(Date.UTC(todayYear, todayMonth, 0)).getUTCDate();
  const isEndMonth = todayDay >= daysInMonth - 7;

  const requestedHeatmapYear =
    input?.heatmapYear &&
    Number.isInteger(input.heatmapYear) &&
    input.heatmapYear >= 2020 &&
    input.heatmapYear <= todayYear + 1
      ? input.heatmapYear
      : todayYear;

  const effectiveBranchIds = branchId
    ? [branchId]
    : Array.isArray(input?.allowedBranchIds)
      ? input.allowedBranchIds
      : null;
  const emptyBranchScope =
    effectiveBranchIds !== null && effectiveBranchIds.length === 0;

  const [
    branchRows,
    ledgerRows,
    unitRows,
    allOrders,
    customerRows,
    conversationRows,
    activePromoRows,
    purposeRows,
    financeCategoryRows,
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
    emptyBranchScope
      ? Promise.resolve([])
      : db.query.financialTransactions.findMany({
          where: effectiveBranchIds
            ? inArray(financialTransactions.branchId, effectiveBranchIds)
            : undefined,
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
    emptyBranchScope
      ? Promise.resolve([])
      : effectiveBranchIds
        ? db
            .select({
              id: units.id,
              branchId: units.branchId,
              operationalStatus: units.operationalStatus,
            })
            .from(units)
            .where(inArray(units.branchId, effectiveBranchIds))
        : db
            .select({
              id: units.id,
              branchId: units.branchId,
              operationalStatus: units.operationalStatus,
            })
            .from(units),
    emptyBranchScope
      ? Promise.resolve([])
      : db.query.orders.findMany({
          where: effectiveBranchIds
            ? inArray(orders.branchId, effectiveBranchIds)
            : undefined,
          with: {
            status: true,
            customer: true,
            payments: {
              with: {
                paymentMethod: true,
              },
            },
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
    db
      .select({
        id: financialCategories.id,
        code: financialCategories.code,
        name: financialCategories.name,
        direction: financialCategories.direction,
      })
      .from(financialCategories)
      .orderBy(asc(financialCategories.id)),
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

  const filteredUnits = unitRows.filter((u) => isAllowedBranch(u.branchId));
  const filteredOrders = allOrders.filter((o) => isAllowedBranch(o.branchId));

  let earliestDate: Date | null = null;
  let minYear = todayYear;
  for (const r of records) {
    if (!earliestDate || r.effectiveAt.getTime() < earliestDate.getTime()) {
      earliestDate = r.effectiveAt;
    }
    const ry = Number(getLocalDateKey(r.effectiveAt, timeZone).slice(0, 4));
    if (ry < minYear) {
      minYear = ry;
    }
  }
  for (const o of filteredOrders) {
    if (!earliestDate || o.createdAt.getTime() < earliestDate.getTime()) {
      earliestDate = o.createdAt;
    }
    const oy = Number(getLocalDateKey(o.createdAt, timeZone).slice(0, 4));
    if (oy < minYear) {
      minYear = oy;
    }
  }

  const availableYears: number[] = [];
  for (let y = todayYear; y >= minYear; y -= 1) {
    availableYears.push(y);
  }
  if (!availableYears.includes(requestedHeatmapYear)) {
    availableYears.unshift(requestedHeatmapYear);
  }

  const customRange =
    timeframe === "custom"
      ? { startDate: input?.startDate, endDate: input?.endDate }
      : undefined;

  const span = getTimeframeDaySpan(
    timeframe,
    now,
    timeZone,
    customRange,
    earliestDate
  );

  const period = aggregateCashflowMetrics({
    records,
    branches: scopedBranchRows.map((b) => ({ id: b.id, name: b.name })),
    timeframe,
    timeZone,
    now,
    branchId,
    customRange,
    earliestRecordDate: earliestDate,
  });

  const rentedUnitIds = new Set<number>();
  let pendingOrders = 0;
  let pendingRevenueAmount = 0;
  let unrealizedRevenueAmount = 0;
  let activeReceivablesAmount = 0;
  let unpaidOrderCount = 0;
  let pickupsToday = 0;
  let returnsToday = 0;
  let overdueOrders = 0;
  let todayOrdersCount = 0;
  let yesterdayOrdersCount = 0;

  const orderById = new Map(filteredOrders.map((o) => [o.id, o]));
  const activeRentals: DashboardActiveRentalItem[] = [];

  for (const order of filteredOrders) {
    const code = order.status.code;
    if (code === "cancel") {
      continue;
    }

    const createdIdx = toDayIndexFromKey(
      getLocalDateKey(order.createdAt, timeZone)
    );
    if (createdIdx === todayIdx) {
      todayOrdersCount += 1;
    } else if (createdIdx === yesterdayIdx) {
      yesterdayOrdersCount += 1;
    }

    const remaining = Math.max(0, order.totalAmount - order.paidAmount);
    if (remaining > 0) {
      activeReceivablesAmount += remaining;
      unpaidOrderCount += 1;
    }

    if (code === "pending") {
      pendingOrders += 1;
      pendingRevenueAmount += order.totalAmount;
    }

    if (
      (code === "pending" || code === "paid") &&
      order.endAt.getTime() > now.getTime()
    ) {
      unrealizedRevenueAmount += order.totalAmount;
    }

    if (code === "rent") {
      for (const item of order.items) {
        rentedUnitIds.add(item.unitId);
      }
      if (getLocalDateKey(order.endAt, timeZone) === todayKey) {
        returnsToday += 1;
      }
      const isOverdue = order.endAt.getTime() < now.getTime();
      if (isOverdue) {
        overdueOrders += 1;
      }
      const firstName =
        order.customer.fullNameKtp.trim().split(/\s+/)[0] ||
        order.customer.fullNameKtp;
      activeRentals.push({
        id: order.id,
        bookingCode: order.bookingCode,
        customerFirstName: firstName,
        customerName: order.customer.fullNameKtp,
        unitLabels: order.items.map((item) => item.unit.unitModel.name),
        statusCode: code,
        statusLabel: order.status.label,
        endAtLabel: getLocalDayMonthTime(order.endAt, timeZone),
        isOverdue,
      });
    }

    if (
      (code === "pending" || code === "paid") &&
      getLocalDateKey(order.startAt, timeZone) === todayKey
    ) {
      pickupsToday += 1;
    }
  }

  let todayRevenueAmount = 0;
  let yesterdayRevenueAmount = 0;
  const todayRealizedTransactions: DashboardTodayTransactionItem[] = [];
  const heatmapDailyOrders = new Map<string, Set<number>>();

  const modelStatsMap = new Map<
    number,
    {
      modelId: number;
      modelName: string;
      orderIds: Set<number>;
      revenueAmount: number;
    }
  >();
  const tenantStatsMap = new Map<
    number,
    {
      customerId: number;
      name: string;
      phone: string;
      orderIds: Set<number>;
      totalSpent: number;
    }
  >();
  const orderPeriodRevenue = new Map<number, number>();
  const orderPeriodLatestPaidAt = new Map<number, Date>();
  const orderPeriodMethodName = new Map<number, string>();
  const currentPeriodOrderIds = new Set<number>();
  const prevPeriodOrderIds = new Set<number>();

  for (const record of records) {
    if (record.direction !== "income") {
      continue;
    }
    const dayKey = getLocalDateKey(record.effectiveAt, timeZone);
    const dayIdx = toDayIndexFromKey(dayKey);

    if (dayIdx === todayIdx) {
      todayRevenueAmount += record.amount;
      if (record.paymentId !== null && record.orderId !== null) {
        const ord = orderById.get(record.orderId);
        if (ord) {
          const firstName =
            ord.customer.fullNameKtp.trim().split(/\s+/)[0] ||
            ord.customer.fullNameKtp;
          todayRealizedTransactions.push({
            id: record.paymentId,
            bookingCode: ord.bookingCode,
            timeLabel: getLocalTimeHm(record.effectiveAt, timeZone),
            customerFirstName: firstName,
            customerName: ord.customer.fullNameKtp,
            methodName: record.paymentMethodName ?? "Pembayaran",
            amount: record.amount,
          });
        }
      }
    } else if (dayIdx === yesterdayIdx) {
      yesterdayRevenueAmount += record.amount;
    }

    if (
      record.orderId !== null &&
      Number(dayKey.slice(0, 4)) === requestedHeatmapYear
    ) {
      const set = heatmapDailyOrders.get(dayKey) ?? new Set<number>();
      set.add(record.orderId);
      heatmapDailyOrders.set(dayKey, set);
    }

    if (record.orderId === null) {
      continue;
    }

    if (dayIdx >= span.previousStartDay && dayIdx <= span.previousEndDay) {
      prevPeriodOrderIds.add(record.orderId);
      continue;
    }

    if (dayIdx < span.currentStartDay || dayIdx > span.currentEndDay) {
      continue;
    }

    currentPeriodOrderIds.add(record.orderId);

    const order = orderById.get(record.orderId);
    if (!order) {
      continue;
    }

    orderPeriodRevenue.set(
      order.id,
      (orderPeriodRevenue.get(order.id) ?? 0) + record.amount
    );
    const prevDate = orderPeriodLatestPaidAt.get(order.id);
    if (!prevDate || record.effectiveAt.getTime() > prevDate.getTime()) {
      orderPeriodLatestPaidAt.set(order.id, record.effectiveAt);
    }
    if (record.paymentMethodName) {
      orderPeriodMethodName.set(order.id, record.paymentMethodName);
    }

    const tenantEntry = tenantStatsMap.get(order.customer.id) ?? {
      customerId: order.customer.id,
      name: order.customer.fullNameKtp,
      phone: order.customer.phone,
      orderIds: new Set<number>(),
      totalSpent: 0,
    };
    tenantEntry.orderIds.add(order.id);
    tenantEntry.totalSpent += record.amount;
    tenantStatsMap.set(order.customer.id, tenantEntry);

    if (order.items.length > 0) {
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
  }

  let periodDiscountsAmount = 0;
  let totalDurationHours = 0;
  let durationOrderCount = 0;
  for (const ordId of currentPeriodOrderIds) {
    const ord = orderById.get(ordId);
    if (!ord) {
      continue;
    }
    periodDiscountsAmount += Math.max(0, ord.discountAmount);
    const hours =
      Math.abs(ord.endAt.getTime() - ord.startAt.getTime()) / 3_600_000;
    if (hours > 0) {
      totalDurationHours += hours;
      durationOrderCount += 1;
    }
  }

  let prevDiscountsAmount = 0;
  for (const ordId of prevPeriodOrderIds) {
    const ord = orderById.get(ordId);
    if (ord) {
      prevDiscountsAmount += Math.max(0, ord.discountAmount);
    }
  }

  const avgDurationHours =
    durationOrderCount > 0
      ? Math.round((totalDurationHours / durationOrderCount) * 10) / 10
      : 0;
  const avgOrderValue =
    period.paidOrderCount > 0
      ? Math.round(period.income / period.paidOrderCount)
      : 0;

  const heatmapCounts = new Map<string, number>();
  for (const [k, set] of heatmapDailyOrders.entries()) {
    heatmapCounts.set(k, set.size);
  }
  const { weeks: heatmapWeeks, totalOrders: heatmapTotalOrders } =
    buildHeatmapWeeks(requestedHeatmapYear, heatmapCounts);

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

  const topModels: DashboardTopModelItem[] = Array.from(modelStatsMap.values())
    .map((item) => ({
      modelId: item.modelId,
      modelName: item.modelName,
      paidOrders: item.orderIds.size,
      revenueAmount: item.revenueAmount,
    }))
    .sort((a, b) => b.revenueAmount - a.revenueAmount)
    .slice(0, 6);

  const topTenants: DashboardTopTenantItem[] = Array.from(
    tenantStatsMap.values()
  )
    .map((item) => ({
      customerId: item.customerId,
      name: item.name,
      phone: item.phone,
      orderCount: item.orderIds.size,
      totalSpent: item.totalSpent,
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 6);

  const breakdownOrders: DashboardBreakdownOrderItem[] = Array.from(
    currentPeriodOrderIds
  )
    .map((ordId) => {
      const ord = orderById.get(ordId);
      if (!ord) {
        return null;
      }
      const paidAt = orderPeriodLatestPaidAt.get(ordId) ?? ord.updatedAt;
      const methodName =
        orderPeriodMethodName.get(ordId) ??
        ord.payments[0]?.paymentMethod?.name ??
        "Pembayaran";
      const unitSummary = ord.items
        .map(
          (item) =>
            `${item.unit.unitModel.name} ${item.unit.unitModel.storageSpec}`
        )
        .join(", ");
      return {
        sortMs: paidAt.getTime(),
        item: {
          id: ord.id,
          bookingCode: ord.bookingCode,
          paidAtLabel: getLocalDateTimeShort(paidAt, timeZone),
          customerName: ord.customer.fullNameKtp,
          customerPhone: ord.customer.phone,
          unitSummary: unitSummary || "-",
          scheduleLabel: `${getLocalDayMonthTime(ord.startAt, timeZone)} - ${getLocalDayMonthTime(ord.endAt, timeZone)}`,
          methodName,
          statusCode: ord.status.code,
          statusLabel: ord.status.label,
          totalAmount: ord.totalAmount,
          paidAmount: ord.paidAmount,
        },
      };
    })
    .filter(
      (entry): entry is { sortMs: number; item: DashboardBreakdownOrderItem } =>
        entry !== null
    )
    .sort((a, b) => b.sortMs - a.sortMs)
    .map((entry) => entry.item);

  todayRealizedTransactions.sort((a, b) => b.id - a.id);

  const recentLedgerEntries: DashboardLedgerEntryItem[] = ledgerRows
    .filter((row) => {
      if (!isAllowedBranch(row.branchId)) {
        return false;
      }
      const effectiveAt = row.payment?.paidAt ?? row.transactionDate;
      const dayIdx = toDayIndexFromKey(getLocalDateKey(effectiveAt, timeZone));
      return dayIdx >= span.currentStartDay && dayIdx <= span.currentEndDay;
    })
    .map((row) => {
      const effectiveAt = row.payment?.paidAt ?? row.transactionDate;
      const matchedOrder = row.orderId ? orderById.get(row.orderId) : undefined;
      return {
        sortMs: effectiveAt.getTime(),
        item: {
          id: row.id,
          dateLabel: getLocalDateTimeShort(effectiveAt, timeZone),
          direction: row.direction,
          amount: row.amount,
          description: row.description,
          categoryName: row.financialCategory.name,
          branchCode: row.branch.code,
          branchName: row.branch.name,
          bookingCode: matchedOrder?.bookingCode ?? null,
        },
      };
    })
    .sort((a, b) => b.sortMs - a.sortMs)
    .slice(0, 15)
    .map((entry) => entry.item);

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
    heatmapYear: requestedHeatmapYear,
    availableYears,
    heatmapWeeks,
    heatmapTotalOrders,
    period,
    operations: {
      totalUnits,
      availableUnits,
      rentedUnits,
      maintenanceUnits,
      utilizationPercent,
      pendingOrders,
      pendingRevenueAmount,
      unrealizedRevenueAmount,
      activeReceivablesAmount,
      unpaidOrderCount,
      periodDiscountsAmount,
      periodDiscountsDeltaPercent: computeDeltaPercent(
        periodDiscountsAmount,
        prevDiscountsAmount
      ),
      todayRevenueAmount,
      todayRevenueDeltaPercent: computeDeltaPercent(
        todayRevenueAmount,
        yesterdayRevenueAmount
      ),
      todayOrdersCount,
      todayOrdersDeltaPercent: computeDeltaPercent(
        todayOrdersCount,
        yesterdayOrdersCount
      ),
      avgOrderValue,
      avgDurationHours,
      pickupsToday,
      returnsToday,
      overdueOrders,
      totalCustomers: customerRows.length,
      unreadWaMessages,
      humanTakeoverChats,
      activePromoCount: activePromoRows.length,
      isEndMonth,
    },
    topModels,
    activeRentals,
    topTenants,
    todayRealizedTransactions,
    recentLedgerEntries,
    breakdownOrders,
    purposeAnalytics,
    branches: scopedBranchRows
      .filter((b) => b.isActive)
      .map((b) => ({ id: b.id, name: b.name, code: b.code })),
    financeCategories: financeCategoryRows,
    activePromos: activePromoRows,
  };
}
