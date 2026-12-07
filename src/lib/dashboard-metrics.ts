export type DashboardTimeframe = "7d" | "30d" | "90d" | "mtd" | "1y";

export interface CashLedgerRecord {
  effectiveAt: Date;
  direction: "income" | "expense";
  amount: number;
  branchId: number;
  branchName: string;
  paymentId: number | null;
  orderId: number | null;
  paymentMethodName: string | null;
  paymentType: "dp" | "settlement" | "penalty" | "refund" | null;
  categoryCode: string;
}

export interface DashboardChartPoint {
  key: string;
  label: string;
  shortLabel: string;
  income: number;
  expense: number;
  profit: number;
  paymentCount: number;
}

export interface DashboardMethodBreakdown {
  methodName: string;
  count: number;
  amount: number;
  sharePercent: number;
}

export interface DashboardBranchBreakdown {
  branchId: number;
  branchName: string;
  income: number;
  expense: number;
  profit: number;
}

export interface DashboardPeriodSummary {
  income: number;
  expense: number;
  profit: number;
  paymentCount: number;
  paidOrderCount: number;
  averagePaymentValue: number;
  profitMarginPercent: number | null;
  incomeDeltaPercent: number | null;
  expenseDeltaPercent: number | null;
  profitDeltaPercent: number | null;
  series: DashboardChartPoint[];
  paymentMethods: DashboardMethodBreakdown[];
  branchBreakdown: DashboardBranchBreakdown[];
}

const VALID_TIMEFRAMES = new Set<DashboardTimeframe>([
  "7d",
  "30d",
  "90d",
  "mtd",
  "1y",
]);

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

export function parseDashboardTimeframe(
  raw: string | null | undefined
): DashboardTimeframe {
  if (!raw) {
    return "30d";
  }
  const normalized = raw.trim().toLowerCase() as DashboardTimeframe;
  if (!VALID_TIMEFRAMES.has(normalized)) {
    throw new Error(
      "Timeframe dashboard tidak valid. Pilih 7d, 30d, 90d, mtd, atau 1y."
    );
  }
  return normalized;
}

function getDatePartsInTimeZone(
  date: Date,
  timeZone: string
): { year: number; month: number; day: number } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  return { year, month, day };
}

function toDayIndex(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function fromDayIndex(dayIndex: number): {
  year: number;
  month: number;
  day: number;
} {
  const d = new Date(dayIndex * 86_400_000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function formatDayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function formatShortDay(month: number, day: number): string {
  return `${day} ${SHORT_MONTHS_ID[month - 1] ?? ""}`;
}

function formatLongDay(year: number, month: number, day: number): string {
  return `${day} ${SHORT_MONTHS_ID[month - 1] ?? ""} ${year}`;
}

function formatShortMonth(year: number, month: number): string {
  return `${SHORT_MONTHS_ID[month - 1] ?? ""} ${String(year).slice(-2)}`;
}

function formatLongMonth(year: number, month: number): string {
  return `${SHORT_MONTHS_ID[month - 1] ?? ""} ${year}`;
}

export function computeDeltaPercent(
  current: number,
  previous: number
): number | null {
  if (previous === 0) {
    return null;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

export function getTimeframeDaySpan(
  timeframe: DashboardTimeframe,
  now: Date,
  timeZone: string
): {
  currentStartDay: number;
  currentEndDay: number;
  previousStartDay: number;
  previousEndDay: number;
  queryStartUtc: Date;
} {
  const today = getDatePartsInTimeZone(now, timeZone);
  const todayIndex = toDayIndex(today.year, today.month, today.day);

  if (timeframe === "7d") {
    const currentStartDay = todayIndex - 6;
    const previousEndDay = currentStartDay - 1;
    const previousStartDay = previousEndDay - 6;
    return {
      currentStartDay,
      currentEndDay: todayIndex,
      previousStartDay,
      previousEndDay,
      queryStartUtc: new Date((previousStartDay - 1) * 86_400_000),
    };
  }

  if (timeframe === "30d") {
    const currentStartDay = todayIndex - 29;
    const previousEndDay = currentStartDay - 1;
    const previousStartDay = previousEndDay - 29;
    return {
      currentStartDay,
      currentEndDay: todayIndex,
      previousStartDay,
      previousEndDay,
      queryStartUtc: new Date((previousStartDay - 1) * 86_400_000),
    };
  }

  if (timeframe === "90d") {
    const currentStartDay = todayIndex - 90;
    const previousEndDay = currentStartDay - 1;
    const previousStartDay = previousEndDay - 90;
    return {
      currentStartDay,
      currentEndDay: todayIndex,
      previousStartDay,
      previousEndDay,
      queryStartUtc: new Date((previousStartDay - 1) * 86_400_000),
    };
  }

  if (timeframe === "mtd") {
    const currentStartDay = toDayIndex(today.year, today.month, 1);
    const elapsedDays = todayIndex - currentStartDay + 1;
    const prevMonthYear = today.month === 1 ? today.year - 1 : today.year;
    const prevMonth = today.month === 1 ? 12 : today.month - 1;
    const previousStartDay = toDayIndex(prevMonthYear, prevMonth, 1);
    const prevMonthLastDay = toDayIndex(today.year, today.month, 1) - 1;
    const previousEndDay = Math.min(
      previousStartDay + elapsedDays - 1,
      prevMonthLastDay
    );
    return {
      currentStartDay,
      currentEndDay: todayIndex,
      previousStartDay,
      previousEndDay,
      queryStartUtc: new Date((previousStartDay - 1) * 86_400_000),
    };
  }

  const startMonthTotal = today.year * 12 + (today.month - 1) - 11;
  const startYear = Math.floor(startMonthTotal / 12);
  const startMonth = (startMonthTotal % 12) + 1;
  const currentStartDay = toDayIndex(startYear, startMonth, 1);

  const prevStartMonthTotal = startMonthTotal - 12;
  const prevStartYear = Math.floor(prevStartMonthTotal / 12);
  const prevStartMonth = (prevStartMonthTotal % 12) + 1;
  const previousStartDay = toDayIndex(prevStartYear, prevStartMonth, 1);
  const previousEndDay = currentStartDay - 1;

  return {
    currentStartDay,
    currentEndDay: todayIndex,
    previousStartDay,
    previousEndDay,
    queryStartUtc: new Date((previousStartDay - 1) * 86_400_000),
  };
}

export function aggregateCashflowMetrics(input: {
  records: CashLedgerRecord[];
  branches: Array<{ id: number; name: string }>;
  timeframe: DashboardTimeframe;
  timeZone: string;
  now: Date;
  branchId?: number | null;
}): DashboardPeriodSummary {
  const { records, branches, timeframe, timeZone, now, branchId } = input;
  const span = getTimeframeDaySpan(timeframe, now, timeZone);

  const buckets: DashboardChartPoint[] = [];
  const bucketIndexByKey = new Map<string, number>();

  if (timeframe === "1y") {
    const today = getDatePartsInTimeZone(now, timeZone);
    const endMonthTotal = today.year * 12 + (today.month - 1);
    for (let offset = 11; offset >= 0; offset -= 1) {
      const mTotal = endMonthTotal - offset;
      const y = Math.floor(mTotal / 12);
      const m = (mTotal % 12) + 1;
      const key = formatMonthKey(y, m);
      bucketIndexByKey.set(key, buckets.length);
      buckets.push({
        key,
        label: formatLongMonth(y, m),
        shortLabel: formatShortMonth(y, m),
        income: 0,
        expense: 0,
        profit: 0,
        paymentCount: 0,
      });
    }
  } else if (timeframe === "90d") {
    for (let i = 0; i < 13; i += 1) {
      const startDay = span.currentStartDay + i * 7;
      const endDay = Math.min(startDay + 6, span.currentEndDay);
      const startParts = fromDayIndex(startDay);
      const endParts = fromDayIndex(endDay);
      const key = `w-${i}`;
      bucketIndexByKey.set(key, i);
      buckets.push({
        key,
        label: `${formatShortDay(startParts.month, startParts.day)} - ${formatLongDay(endParts.year, endParts.month, endParts.day)}`,
        shortLabel: formatShortDay(startParts.month, startParts.day),
        income: 0,
        expense: 0,
        profit: 0,
        paymentCount: 0,
      });
    }
  } else {
    for (
      let dayIdx = span.currentStartDay;
      dayIdx <= span.currentEndDay;
      dayIdx += 1
    ) {
      const p = fromDayIndex(dayIdx);
      const key = formatDayKey(p.year, p.month, p.day);
      bucketIndexByKey.set(key, buckets.length);
      buckets.push({
        key,
        label: formatLongDay(p.year, p.month, p.day),
        shortLabel: formatShortDay(p.month, p.day),
        income: 0,
        expense: 0,
        profit: 0,
        paymentCount: 0,
      });
    }
  }

  let currentIncome = 0;
  let currentExpense = 0;
  let currentPaymentCount = 0;
  let previousIncome = 0;
  let previousExpense = 0;

  const paidOrderIds = new Set<number>();
  const methodTotals = new Map<string, { count: number; amount: number }>();
  const branchTotals = new Map<
    number,
    { branchId: number; branchName: string; income: number; expense: number }
  >();

  for (const b of branches) {
    if (!branchId || b.id === branchId) {
      branchTotals.set(b.id, {
        branchId: b.id,
        branchName: b.name,
        income: 0,
        expense: 0,
      });
    }
  }

  for (const record of records) {
    if (branchId && record.branchId !== branchId) {
      continue;
    }

    const p = getDatePartsInTimeZone(record.effectiveAt, timeZone);
    const dayIdx = toDayIndex(p.year, p.month, p.day);

    if (dayIdx >= span.previousStartDay && dayIdx <= span.previousEndDay) {
      if (record.direction === "income") {
        previousIncome += record.amount;
      } else {
        previousExpense += record.amount;
      }
      continue;
    }

    if (dayIdx < span.currentStartDay || dayIdx > span.currentEndDay) {
      continue;
    }

    let bucketIndex: number | undefined;
    if (timeframe === "1y") {
      bucketIndex = bucketIndexByKey.get(formatMonthKey(p.year, p.month));
    } else if (timeframe === "90d") {
      const weekSlot = Math.min(
        12,
        Math.floor((dayIdx - span.currentStartDay) / 7)
      );
      bucketIndex = bucketIndexByKey.get(`w-${weekSlot}`);
    } else {
      bucketIndex = bucketIndexByKey.get(formatDayKey(p.year, p.month, p.day));
    }

    const bucket = bucketIndex !== undefined ? buckets[bucketIndex] : undefined;

    if (record.direction === "income") {
      currentIncome += record.amount;
      if (bucket) {
        bucket.income += record.amount;
        bucket.profit += record.amount;
      }
      if (record.paymentId !== null) {
        currentPaymentCount += 1;
        if (bucket) {
          bucket.paymentCount += 1;
        }
        if (record.orderId !== null) {
          paidOrderIds.add(record.orderId);
        }
        const methodName = record.paymentMethodName?.trim() || "Lainnya";
        const existingMethod = methodTotals.get(methodName) ?? {
          count: 0,
          amount: 0,
        };
        existingMethod.count += 1;
        existingMethod.amount += record.amount;
        methodTotals.set(methodName, existingMethod);
      }
    } else {
      currentExpense += record.amount;
      if (bucket) {
        bucket.expense += record.amount;
        bucket.profit -= record.amount;
      }
    }

    const branchEntry = branchTotals.get(record.branchId) ?? {
      branchId: record.branchId,
      branchName: record.branchName,
      income: 0,
      expense: 0,
    };
    if (record.direction === "income") {
      branchEntry.income += record.amount;
    } else {
      branchEntry.expense += record.amount;
    }
    branchTotals.set(record.branchId, branchEntry);
  }

  const currentProfit = currentIncome - currentExpense;
  const previousProfit = previousIncome - previousExpense;

  const totalMethodAmount = Array.from(methodTotals.values()).reduce(
    (sum, item) => sum + item.amount,
    0
  );

  const paymentMethods: DashboardMethodBreakdown[] = Array.from(
    methodTotals.entries()
  )
    .map(([methodName, stat]) => ({
      methodName,
      count: stat.count,
      amount: stat.amount,
      sharePercent:
        totalMethodAmount > 0
          ? Math.round((stat.amount / totalMethodAmount) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const branchBreakdown: DashboardBranchBreakdown[] = Array.from(
    branchTotals.values()
  )
    .map((item) => ({
      ...item,
      profit: item.income - item.expense,
    }))
    .sort((a, b) => b.profit - a.profit);

  const averagePaymentValue =
    currentPaymentCount > 0
      ? Math.round(
          Array.from(methodTotals.values()).reduce(
            (sum, item) => sum + item.amount,
            0
          ) / currentPaymentCount
        )
      : 0;

  const profitMarginPercent =
    currentIncome > 0
      ? Math.round((currentProfit / currentIncome) * 1000) / 10
      : null;

  return {
    income: currentIncome,
    expense: currentExpense,
    profit: currentProfit,
    paymentCount: currentPaymentCount,
    paidOrderCount: paidOrderIds.size,
    averagePaymentValue,
    profitMarginPercent,
    incomeDeltaPercent: computeDeltaPercent(currentIncome, previousIncome),
    expenseDeltaPercent: computeDeltaPercent(currentExpense, previousExpense),
    profitDeltaPercent: computeDeltaPercent(currentProfit, previousProfit),
    series: buckets,
    paymentMethods,
    branchBreakdown,
  };
}
