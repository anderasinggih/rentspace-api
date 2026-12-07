import { describe, expect, it } from "vitest";
import {
  aggregateCashflowMetrics,
  computeDeltaPercent,
  type CashLedgerRecord,
} from "../dashboard-metrics";

describe("Payment-time dashboard metrics aggregation", () => {
  const branches = [
    { id: 1, name: "Cabang Pusat" },
    { id: 2, name: "Cabang Selatan" },
  ];

  it("buckets profit and transaction counts strictly by payment timestamp in Asia/Jakarta", () => {
    const now = new Date("2026-12-07T04:00:00.000Z");
    const records: CashLedgerRecord[] = [
      {
        effectiveAt: new Date("2026-12-06T18:30:00.000Z"),
        direction: "income",
        amount: 200_000,
        branchId: 1,
        branchName: "Cabang Pusat",
        paymentId: 101,
        orderId: 11,
        paymentMethodName: "QRIS",
        paymentType: "settlement",
        categoryCode: "rental_income",
      },
      {
        effectiveAt: new Date("2026-12-07T02:00:00.000Z"),
        direction: "expense",
        amount: 50_000,
        branchId: 1,
        branchName: "Cabang Pusat",
        paymentId: null,
        orderId: null,
        paymentMethodName: null,
        paymentType: null,
        categoryCode: "operational_expense",
      },
      {
        effectiveAt: new Date("2026-11-30T03:00:00.000Z"),
        direction: "income",
        amount: 100_000,
        branchId: 1,
        branchName: "Cabang Pusat",
        paymentId: 99,
        orderId: 9,
        paymentMethodName: "Transfer BCA",
        paymentType: "dp",
        categoryCode: "rental_income",
      },
    ];

    const summary = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "7d",
      timeZone: "Asia/Jakarta",
      now,
    });

    expect(summary.series).toHaveLength(7);
    expect(summary.granularity).toBe("day");
    expect(summary.rangeStartDate).toBe("2026-12-01");
    expect(summary.rangeEndDate).toBe("2026-12-07");

    const todayBucket = summary.series.find((p) => p.key === "2026-12-07");
    expect(todayBucket).toBeDefined();
    expect(todayBucket?.income).toBe(200_000);
    expect(todayBucket?.expense).toBe(50_000);
    expect(todayBucket?.profit).toBe(150_000);
    expect(todayBucket?.cumulativeProfit).toBe(150_000);
    expect(todayBucket?.paymentCount).toBe(1);
    expect(todayBucket?.paidOrderCount).toBe(1);
    expect(todayBucket?.averagePayment).toBe(200_000);

    expect(summary.income).toBe(200_000);
    expect(summary.expense).toBe(50_000);
    expect(summary.profit).toBe(150_000);
    expect(summary.profitMarginPercent).toBe(75);
    expect(summary.incomeDeltaPercent).toBe(100);
    expect(summary.profitDeltaPercent).toBe(50);
    expect(summary.paymentCountDeltaPercent).toBe(0);
    expect(summary.paymentMethods).toEqual([
      { methodName: "QRIS", count: 1, amount: 200_000, sharePercent: 100 },
    ]);
  });

  it("supports custom date ranges with adaptive granularity and strict validation", () => {
    const now = new Date("2026-12-07T04:00:00.000Z");
    const records: CashLedgerRecord[] = [
      {
        effectiveAt: new Date("2026-12-02T05:00:00.000Z"),
        direction: "income",
        amount: 100_000,
        branchId: 1,
        branchName: "Cabang Pusat",
        paymentId: 1,
        orderId: 10,
        paymentMethodName: "QRIS",
        paymentType: "dp",
        categoryCode: "rental_income",
      },
      {
        effectiveAt: new Date("2026-12-04T05:00:00.000Z"),
        direction: "income",
        amount: 150_000,
        branchId: 1,
        branchName: "Cabang Pusat",
        paymentId: 2,
        orderId: 10,
        paymentMethodName: "QRIS",
        paymentType: "settlement",
        categoryCode: "rental_income",
      },
    ];

    const dailyCustom = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "custom",
      timeZone: "Asia/Jakarta",
      now,
      customRange: { startDate: "2026-12-01", endDate: "2026-12-05" },
    });
    expect(dailyCustom.granularity).toBe("day");
    expect(dailyCustom.series).toHaveLength(5);
    expect(dailyCustom.paymentCount).toBe(2);
    expect(dailyCustom.paidOrderCount).toBe(1);
    expect(dailyCustom.series[1]?.cumulativeProfit).toBe(100_000);
    expect(dailyCustom.series[3]?.cumulativeProfit).toBe(250_000);
    expect(dailyCustom.series[4]?.cumulativeProfit).toBe(250_000);

    const weeklyCustom = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "custom",
      timeZone: "Asia/Jakarta",
      now,
      customRange: { startDate: "2026-09-01", endDate: "2026-12-07" },
    });
    expect(weeklyCustom.granularity).toBe("week");
    expect(weeklyCustom.income).toBe(250_000);

    const monthlyCustom = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "custom",
      timeZone: "Asia/Jakarta",
      now,
      customRange: { startDate: "2026-01-01", endDate: "2026-12-07" },
    });
    expect(monthlyCustom.granularity).toBe("month");
    expect(monthlyCustom.series).toHaveLength(12);
    expect(monthlyCustom.income).toBe(250_000);

    expect(() =>
      aggregateCashflowMetrics({
        records,
        branches,
        timeframe: "custom",
        timeZone: "Asia/Jakarta",
        now,
        customRange: { startDate: "2026-12-10", endDate: "2026-12-01" },
      })
    ).toThrow();
  });

  it("supports branch filtering and builds zero-gap series for all presets", () => {
    const now = new Date("2026-12-07T04:00:00.000Z");
    const records: CashLedgerRecord[] = [
      {
        effectiveAt: new Date("2026-12-07T02:00:00.000Z"),
        direction: "income",
        amount: 300_000,
        branchId: 1,
        branchName: "Cabang Pusat",
        paymentId: 1,
        orderId: 1,
        paymentMethodName: "QRIS",
        paymentType: "settlement",
        categoryCode: "rental_income",
      },
      {
        effectiveAt: new Date("2026-12-07T03:00:00.000Z"),
        direction: "income",
        amount: 120_000,
        branchId: 2,
        branchName: "Cabang Selatan",
        paymentId: 2,
        orderId: 2,
        paymentMethodName: "Tunai",
        paymentType: "dp",
        categoryCode: "rental_income",
      },
    ];

    const branchTwo = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "30d",
      timeZone: "Asia/Jakarta",
      now,
      branchId: 2,
    });
    expect(branchTwo.series).toHaveLength(30);
    expect(branchTwo.income).toBe(120_000);
    expect(branchTwo.branchBreakdown).toHaveLength(1);
    expect(branchTwo.branchBreakdown[0]?.branchId).toBe(2);

    const ninety = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "90d",
      timeZone: "Asia/Jakarta",
      now,
    });
    expect(ninety.series).toHaveLength(13);
    expect(ninety.income).toBe(420_000);

    const mtd = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "mtd",
      timeZone: "Asia/Jakarta",
      now,
    });
    expect(mtd.series).toHaveLength(7);

    const yearly = aggregateCashflowMetrics({
      records,
      branches,
      timeframe: "1y",
      timeZone: "Asia/Jakarta",
      now,
    });
    expect(yearly.series).toHaveLength(12);
    expect(yearly.series[11]?.key).toBe("2026-12");
    expect(yearly.series[11]?.income).toBe(420_000);
  });

  it("returns null delta when previous period is zero", () => {
    expect(computeDeltaPercent(100_000, 0)).toBeNull();
    expect(computeDeltaPercent(50_000, 100_000)).toBe(-50);
  });
});
