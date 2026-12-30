export type DashboardTimeframe =
  | "7d"
  | "30d"
  | "90d"
  | "mtd"
  | "ytd"
  | "1y"
  | "all"
  | "custom";

export type DashboardGranularity = "day" | "week" | "month";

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
  cumulativeProfit: number;
  cumulativeOrders: number;
  prevCumulativeProfit: number;
  prevCumulativeOrders: number;
  paymentCount: number;
  paidOrderCount: number;
  averagePayment: number;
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
  granularity: DashboardGranularity;
  rangeStartDate: string;
  rangeEndDate: string;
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
  paymentCountDeltaPercent: number | null;
  series: DashboardChartPoint[];
  paymentMethods: DashboardMethodBreakdown[];
  branchBreakdown: DashboardBranchBreakdown[];
}

const VALID_TIMEFRAMES = new Set<DashboardTimeframe>([
  "7d",
  "30d",
  "90d",
  "mtd",
  "ytd",
  "1y",
  "all",
  "custom",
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

const MAX_CUSTOM_SPAN_DAYS = 731;

export function parseDashboardTimeframe(
  raw: string | null | undefined
): DashboardTimeframe {
  if (!raw) {
    return "30d";
  }
  const normalized = raw.trim().toLowerCase() as DashboardTimeframe;
  if (!VALID_TIMEFRAMES.has(normalized)) {
    throw new Error(
      "Timeframe dashboard tidak valid. Pilih 7d, 30d, 90d, mtd, ytd, 1y, all, atau custom."
    );
  }
  return normalized;
}

function parseIsoDateParts(
  raw: string,
  fieldLabel: string
): { year: number; month: number; day: number } {
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error(`Format ${fieldLabel} harus YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`${fieldLabel} tidak valid.`);
  }
  return { year, month, day };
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

export interface TimeframeDaySpan {
  currentStartDay: number;
  currentEndDay: number;
  previousStartDay: number;
  previousEndDay: number;
  granularity: DashboardGranularity;
  rangeStartDate: string;
  rangeEndDate: string;
  queryStartUtc: Date;
  queryEndUtc: Date;
}

export function getTimeframeDaySpan(
  timeframe: DashboardTimeframe,
  now: Date,
  timeZone: string,
  customRange?: { startDate?: string | null; endDate?: string | null },
  earliestRecordDate?: Date | null
): TimeframeDaySpan {
  const today = getDatePartsInTimeZone(now, timeZone);
  const todayIndex = toDayIndex(today.year, today.month, today.day);

  const finalize = (
    currentStartDay: number,
    currentEndDay: number,
    previousStartDay: number,
    previousEndDay: number,
    granularity: DashboardGranularity
  ): TimeframeDaySpan => {
    const startP = fromDayIndex(currentStartDay);
    const endP = fromDayIndex(currentEndDay);
    return {
      currentStartDay,
      currentEndDay,
      previousStartDay,
      previousEndDay,
      granularity,
      rangeStartDate: formatDayKey(startP.year, startP.month, startP.day),
      rangeEndDate: formatDayKey(endP.year, endP.month, endP.day),
      queryStartUtc: new Date((previousStartDay - 1) * 86_400_000),
      queryEndUtc: new Date((currentEndDay + 2) * 86_400_000),
    };
  };

  if (timeframe === "custom") {
    if (!customRange?.startDate || !customRange?.endDate) {
      throw new Error("Tanggal mulai dan tanggal selesai wajib diisi.");
    }
    const startParts = parseIsoDateParts(
      customRange.startDate,
      "tanggal mulai"
    );
    const endParts = parseIsoDateParts(customRange.endDate, "tanggal selesai");
    const currentStartDay = toDayIndex(
      startParts.year,
      startParts.month,
      startParts.day
    );
    const currentEndDay = toDayIndex(
      endParts.year,
      endParts.month,
      endParts.day
    );
    if (currentStartDay > currentEndDay) {
      throw new Error(
        "Tanggal mulai tidak boleh lebih besar dari tanggal selesai."
      );
    }
    const totalDays = currentEndDay - currentStartDay + 1;
    if (totalDays > MAX_CUSTOM_SPAN_DAYS) {
      throw new Error("Rentang tanggal maksimal 2 tahun (731 hari).");
    }
    const previousEndDay = currentStartDay - 1;
    const previousStartDay = previousEndDay - (totalDays - 1);
    const granularity: DashboardGranularity =
      totalDays <= 62 ? "day" : totalDays <= 185 ? "week" : "month";
    return finalize(
      currentStartDay,
      currentEndDay,
      previousStartDay,
      previousEndDay,
      granularity
    );
  }

  if (timeframe === "7d") {
    const currentStartDay = todayIndex - 6;
    const previousEndDay = currentStartDay - 1;
    return finalize(
      currentStartDay,
      todayIndex,
      previousEndDay - 6,
      previousEndDay,
      "day"
    );
  }

  if (timeframe === "30d") {
    const currentStartDay = todayIndex - 29;
    const previousEndDay = currentStartDay - 1;
    return finalize(
      currentStartDay,
      todayIndex,
      previousEndDay - 29,
      previousEndDay,
      "day"
    );
  }

  if (timeframe === "90d") {
    const currentStartDay = todayIndex - 90;
    const previousEndDay = currentStartDay - 1;
    return finalize(
      currentStartDay,
      todayIndex,
      previousEndDay - 90,
      previousEndDay,
      "week"
    );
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
    return finalize(
      currentStartDay,
      todayIndex,
      previousStartDay,
      previousEndDay,
      "day"
    );
  }

  if (timeframe === "ytd") {
    const currentStartDay = toDayIndex(today.year, 1, 1);
    const elapsedDays = todayIndex - currentStartDay + 1;
    const previousStartDay = toDayIndex(today.year - 1, 1, 1);
    const previousEndDay = Math.min(
      previousStartDay + elapsedDays - 1,
      toDayIndex(today.year, 1, 1) - 1
    );
    const granularity: DashboardGranularity =
      elapsedDays <= 62 ? "day" : elapsedDays <= 185 ? "week" : "month";
    return finalize(
      currentStartDay,
      todayIndex,
      previousStartDay,
      previousEndDay,
      granularity
    );
  }

  if (timeframe === "all") {
    const earliestParts = earliestRecordDate
      ? getDatePartsInTimeZone(earliestRecordDate, timeZone)
      : today;
    const earliestIdx = toDayIndex(
      earliestParts.year,
      earliestParts.month,
      earliestParts.day
    );
    const currentStartDay = Math.min(earliestIdx, todayIndex);
    const totalDays = todayIndex - currentStartDay + 1;
    const granularity: DashboardGranularity =
      totalDays <= 62 ? "day" : totalDays <= 185 ? "week" : "month";
    const previousEndDay = currentStartDay - 1;
    const previousStartDay = previousEndDay - (totalDays - 1);
    return finalize(
      currentStartDay,
      todayIndex,
      previousStartDay,
      previousEndDay,
      granularity
    );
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

  return finalize(
    currentStartDay,
    todayIndex,
    previousStartDay,
    previousEndDay,
    "month"
  );
}

export function aggregateCashflowMetrics(input: {
  records: CashLedgerRecord[];
  branches: Array<{ id: number; name: string }>;
  timeframe: DashboardTimeframe;
  timeZone: string;
  now: Date;
  branchId?: number | null;
  customRange?: { startDate?: string | null; endDate?: string | null };
  earliestRecordDate?: Date | null;
}): DashboardPeriodSummary {
  const {
    records,
    branches,
    timeframe,
    timeZone,
    now,
    branchId,
    customRange,
    earliestRecordDate,
  } = input;
  const span = getTimeframeDaySpan(
    timeframe,
    now,
    timeZone,
    customRange,
    earliestRecordDate
  );

  const buckets: DashboardChartPoint[] = [];
  const bucketOrderSets: Array<Set<number>> = [];
  const bucketPaymentIncomeSums: number[] = [];
  const prevBucketProfits: number[] = [];
  const prevBucketOrderSets: Array<Set<number>> = [];
  const bucketIndexByKey = new Map<string, number>();

  if (span.granularity === "month") {
    const startP = fromDayIndex(span.currentStartDay);
    const endP = fromDayIndex(span.currentEndDay);
    const startMonthTotal = startP.year * 12 + (startP.month - 1);
    const endMonthTotal = endP.year * 12 + (endP.month - 1);
    for (let mTotal = startMonthTotal; mTotal <= endMonthTotal; mTotal += 1) {
      const y = Math.floor(mTotal / 12);
      const m = (mTotal % 12) + 1;
      const key = formatMonthKey(y, m);
      bucketIndexByKey.set(key, buckets.length);
      bucketOrderSets.push(new Set<number>());
      bucketPaymentIncomeSums.push(0);
      prevBucketProfits.push(0);
      prevBucketOrderSets.push(new Set<number>());
      buckets.push({
        key,
        label: formatLongMonth(y, m),
        shortLabel: formatShortMonth(y, m),
        income: 0,
        expense: 0,
        profit: 0,
        cumulativeProfit: 0,
        cumulativeOrders: 0,
        prevCumulativeProfit: 0,
        prevCumulativeOrders: 0,
        paymentCount: 0,
        paidOrderCount: 0,
        averagePayment: 0,
      });
    }
  } else if (span.granularity === "week") {
    const totalDays = span.currentEndDay - span.currentStartDay + 1;
    const weekCount = Math.ceil(totalDays / 7);
    for (let i = 0; i < weekCount; i += 1) {
      const startDay = span.currentStartDay + i * 7;
      const endDay = Math.min(startDay + 6, span.currentEndDay);
      const startParts = fromDayIndex(startDay);
      const endParts = fromDayIndex(endDay);
      const key = `w-${i}`;
      bucketIndexByKey.set(key, i);
      bucketOrderSets.push(new Set<number>());
      bucketPaymentIncomeSums.push(0);
      prevBucketProfits.push(0);
      prevBucketOrderSets.push(new Set<number>());
      buckets.push({
        key,
        label: `${formatShortDay(startParts.month, startParts.day)} - ${formatLongDay(endParts.year, endParts.month, endParts.day)}`,
        shortLabel: formatShortDay(startParts.month, startParts.day),
        income: 0,
        expense: 0,
        profit: 0,
        cumulativeProfit: 0,
        cumulativeOrders: 0,
        prevCumulativeProfit: 0,
        prevCumulativeOrders: 0,
        paymentCount: 0,
        paidOrderCount: 0,
        averagePayment: 0,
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
      bucketOrderSets.push(new Set<number>());
      bucketPaymentIncomeSums.push(0);
      prevBucketProfits.push(0);
      prevBucketOrderSets.push(new Set<number>());
      buckets.push({
        key,
        label: formatLongDay(p.year, p.month, p.day),
        shortLabel: formatShortDay(p.month, p.day),
        income: 0,
        expense: 0,
        profit: 0,
        cumulativeProfit: 0,
        cumulativeOrders: 0,
        prevCumulativeProfit: 0,
        prevCumulativeOrders: 0,
        paymentCount: 0,
        paidOrderCount: 0,
        averagePayment: 0,
      });
    }
  }

  const prevStartParts = fromDayIndex(span.previousStartDay);
  const prevStartMonthTotal =
    prevStartParts.year * 12 + (prevStartParts.month - 1);

  let currentIncome = 0;
  let currentExpense = 0;
  let currentPaymentCount = 0;
  let previousIncome = 0;
  let previousExpense = 0;
  let previousPaymentCount = 0;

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
      let prevBucketIdx = -1;
      if (span.granularity === "month") {
        prevBucketIdx = p.year * 12 + (p.month - 1) - prevStartMonthTotal;
      } else if (span.granularity === "week") {
        prevBucketIdx = Math.floor((dayIdx - span.previousStartDay) / 7);
      } else {
        prevBucketIdx = dayIdx - span.previousStartDay;
      }
      const hasPrevSlot =
        prevBucketIdx >= 0 && prevBucketIdx < buckets.length;

      if (record.direction === "income") {
        previousIncome += record.amount;
        if (hasPrevSlot) {
          prevBucketProfits[prevBucketIdx] += record.amount;
        }
        if (record.paymentId !== null) {
          previousPaymentCount += 1;
          if (hasPrevSlot && record.orderId !== null) {
            prevBucketOrderSets[prevBucketIdx].add(record.orderId);
          }
        }
      } else {
        previousExpense += record.amount;
        if (hasPrevSlot) {
          prevBucketProfits[prevBucketIdx] -= record.amount;
        }
      }
      continue;
    }

    if (dayIdx < span.currentStartDay || dayIdx > span.currentEndDay) {
      continue;
    }

    let bucketIndex: number | undefined;
    if (span.granularity === "month") {
      bucketIndex = bucketIndexByKey.get(formatMonthKey(p.year, p.month));
    } else if (span.granularity === "week") {
      const weekSlot = Math.floor((dayIdx - span.currentStartDay) / 7);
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
        if (bucket && bucketIndex !== undefined) {
          bucket.paymentCount += 1;
          bucketPaymentIncomeSums[bucketIndex] += record.amount;
          if (record.orderId !== null) {
            bucketOrderSets[bucketIndex].add(record.orderId);
          }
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

  let runningProfit = 0;
  let runningOrders = 0;
  let runningPrevProfit = 0;
  let runningPrevOrders = 0;
  for (let i = 0; i < buckets.length; i += 1) {
    const bucket = buckets[i];
    runningProfit += bucket.profit;
    runningOrders += bucketOrderSets[i].size;
    runningPrevProfit += prevBucketProfits[i] ?? 0;
    runningPrevOrders += prevBucketOrderSets[i]?.size ?? 0;
    bucket.cumulativeProfit = runningProfit;
    bucket.cumulativeOrders = runningOrders;
    bucket.prevCumulativeProfit = runningPrevProfit;
    bucket.prevCumulativeOrders = runningPrevOrders;
    bucket.paidOrderCount = bucketOrderSets[i].size;
    bucket.averagePayment =
      bucket.paymentCount > 0
        ? Math.round(bucketPaymentIncomeSums[i] / bucket.paymentCount)
        : 0;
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
      ? Math.round(totalMethodAmount / currentPaymentCount)
      : 0;

  const profitMarginPercent =
    currentIncome > 0
      ? Math.round((currentProfit / currentIncome) * 1000) / 10
      : null;

  return {
    granularity: span.granularity,
    rangeStartDate: span.rangeStartDate,
    rangeEndDate: span.rangeEndDate,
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
    paymentCountDeltaPercent: computeDeltaPercent(
      currentPaymentCount,
      previousPaymentCount
    ),
    series: buckets,
    paymentMethods,
    branchBreakdown,
  };
}
