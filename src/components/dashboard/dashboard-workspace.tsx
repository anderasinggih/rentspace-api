"use client";

import { Download, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { FormEvent, useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import type { DashboardTimeframe } from "@/lib/dashboard-metrics";
import type { DashboardOverviewData } from "@/services/dashboard.service";
import { ActivityHeatmap } from "./activity-heatmap";
import {
  BreakdownTransactionsCard,
  FleetOperationalCard,
  LiveActivityTable,
  TodayRealizedTable,
  TopTenantsTable,
  TopUnitsTable,
} from "./dashboard-tables";
import { PaymentDonutChart } from "./payment-donut-chart";
import { StockAreaChart } from "./stock-area-chart";

interface DashboardWorkspaceProps {
  initialData: DashboardOverviewData;
}

const PRESET_OPTIONS: Array<{
  id: Exclude<DashboardTimeframe, "custom" | "1y">;
  label: string;
}> = [
  { id: "7d", label: "7D" },
  { id: "30d", label: "1M" },
  { id: "90d", label: "3M" },
  { id: "mtd", label: "MTD" },
  { id: "ytd", label: "YTD" },
  { id: "all", label: "ALL" },
];

const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatCompactRpNumber(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${sign}${abs.toLocaleString("id-ID")}`;
}

function formatDateRangeLabel(
  timeframe: DashboardTimeframe,
  startIso: string,
  endIso: string
): string {
  if (timeframe === "all") {
    return "All Time";
  }
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const fmtDayMonthYear = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const fmtMonthYear = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "numeric",
  });
  const diffDays = Math.round(
    (end.getTime() - start.getTime()) / 86_400_000
  );
  if (
    diffDays <= 31 &&
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCFullYear() === end.getUTCFullYear()
  ) {
    return `${start.getUTCDate()}–${fmtDayMonthYear.format(end)}`;
  }
  if (diffDays <= 31) {
    return `${fmtDayMonthYear.format(start)} – ${fmtDayMonthYear.format(end)}`;
  }
  return `${fmtMonthYear.format(start)} – ${fmtMonthYear.format(end)}`;
}

function buildFinanceExportUrl(params: {
  startDate: string;
  endDate: string;
  branchId: number | null;
}): string {
  const qs = new URLSearchParams();
  qs.set("startDate", params.startDate);
  qs.set("endDate", params.endDate);
  if (params.branchId) {
    qs.set("branchId", String(params.branchId));
  }
  return `/api/finance/export?${qs.toString()}`;
}

export function DashboardWorkspace({ initialData }: DashboardWorkspaceProps) {
  const [data, setData] = useState<DashboardOverviewData>(initialData);
  const [customOpen, setCustomOpen] = useState(
    initialData.timeframe === "custom"
  );
  const [customStart, setCustomStart] = useState(initialData.startDate);
  const [customEnd, setCustomEnd] = useState(initialData.endDate);
  const [reportMonth, setReportMonth] = useState(() =>
    Number(initialData.endDate.slice(5, 7)) || 1
  );
  const [reportYear, setReportYear] = useState(initialData.heatmapYear);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const dateRangeLabel = formatDateRangeLabel(
    data.timeframe,
    data.startDate,
    data.endDate
  );

  async function loadDashboard(paramsInput: {
    timeframe: DashboardTimeframe;
    branchId: number | null;
    heatmapYear?: number;
    startDate?: string;
    endDate?: string;
  }) {
    setLoading(true);
    setErrorText(null);
    try {
      const params = new URLSearchParams();
      params.set("timeframe", paramsInput.timeframe);
      params.set(
        "heatmapYear",
        String(paramsInput.heatmapYear ?? data.heatmapYear)
      );
      if (paramsInput.timeframe === "custom") {
        if (paramsInput.startDate) {
          params.set("startDate", paramsInput.startDate);
        }
        if (paramsInput.endDate) {
          params.set("endDate", paramsInput.endDate);
        }
      }
      if (paramsInput.branchId) {
        params.set("branchId", String(paramsInput.branchId));
      }
      const response = await fetch(`/api/dashboard?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as DashboardOverviewData & {
        error?: string;
      };
      if (!response.ok) {
        setErrorText(payload.error ?? "Gagal memuat analitik dashboard.");
        return;
      }
      setData(payload);
      setCustomStart(payload.startDate);
      setCustomEnd(payload.endDate);
    } catch {
      setErrorText("Koneksi terputus saat memuat dashboard.");
    } finally {
      setLoading(false);
    }
  }

  function handleApplyCustomRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customStart || !customEnd) {
      setErrorText("Tanggal mulai dan selesai wajib dipilih.");
      return;
    }
    if (customStart > customEnd) {
      setErrorText("Tanggal mulai tidak boleh melebihi tanggal selesai.");
      return;
    }
    void loadDashboard({
      timeframe: "custom",
      branchId: data.branchId,
      startDate: customStart,
      endDate: customEnd,
    });
  }

  const { period, operations } = data;
  const chartCategories = period.series.map((pt) => pt.label);
  const netSeries = period.series.map((pt) => pt.cumulativeProfit);
  const prevNetSeries = period.series.map((pt) => pt.prevCumulativeProfit);
  const orderSeries = period.series.map((pt) => pt.cumulativeOrders);
  const prevOrderSeries = period.series.map((pt) => pt.prevCumulativeOrders);

  const monthLastDay = new Date(
    Date.UTC(reportYear, reportMonth, 0)
  ).getUTCDate();
  const monthlyStart = `${reportYear}-${String(reportMonth).padStart(2, "0")}-01`;
  const monthlyEnd = `${reportYear}-${String(reportMonth).padStart(2, "0")}-${String(monthLastDay).padStart(2, "0")}`;

  const monthlyExportUrl = buildFinanceExportUrl({
    startDate: monthlyStart,
    endDate: monthlyEnd,
    branchId: data.branchId,
  });
  const yearlyExportUrl = buildFinanceExportUrl({
    startDate: `${data.heatmapYear}-01-01`,
    endDate: `${data.heatmapYear}-12-31`,
    branchId: data.branchId,
  });
  const periodExportUrl = buildFinanceExportUrl({
    startDate: data.startDate,
    endDate: data.endDate,
    branchId: data.branchId,
  });

  return (
    <div className="space-y-5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {dateRangeLabel}
          </span>

          {data.branches.length > 1 && (
            <select
              aria-label="Filter cabang dashboard"
              value={data.branchId ?? ""}
              onChange={(e) => {
                const nextBranch = e.target.value
                  ? Number(e.target.value)
                  : null;
                void loadDashboard({
                  timeframe: data.timeframe,
                  branchId: nextBranch,
                  startDate: customStart,
                  endDate: customEnd,
                });
              }}
              className="h-7 cursor-pointer rounded-lg border border-zinc-200 bg-white px-2.5 text-[11px] font-medium text-zinc-800 outline-none dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-200"
            >
              <option value="">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          )}

          {loading && <IosSpinner size="sm" label="Memuat dashboard" />}
        </div>

        <div className="rp-no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-zinc-200/90 bg-zinc-200/60 p-1 dark:border-zinc-800 dark:bg-[#121214]">
          {PRESET_OPTIONS.map((preset) => {
            const active =
              data.timeframe === preset.id ||
              (preset.id === "ytd" && data.timeframe === "1y");
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setCustomOpen(false);
                  void loadDashboard({
                    timeframe: preset.id,
                    branchId: data.branchId,
                  });
                }}
                className={
                  active
                    ? "h-7 shrink-0 cursor-pointer rounded-lg bg-[#007aff] px-3 text-[11px] font-medium text-white shadow-xs transition-colors dark:bg-[#0a84ff]"
                    : "h-7 shrink-0 cursor-pointer rounded-lg px-3 text-[11px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCustomOpen((prev) => !prev)}
            className={
              customOpen || data.timeframe === "custom"
                ? "h-7 shrink-0 cursor-pointer rounded-lg bg-[#007aff] px-3 text-[11px] font-medium text-white shadow-xs transition-colors dark:bg-[#0a84ff]"
                : "h-7 shrink-0 cursor-pointer rounded-lg px-3 text-[11px] font-medium text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
            }
          >
            Custom
          </button>
        </div>
      </div>

      {customOpen && (
        <form
          onSubmit={handleApplyCustomRange}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200/90 bg-white p-3.5 sm:grid-cols-3 sm:items-end dark:border-zinc-800/90 dark:bg-[#121214]"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Start Date
            </label>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 rounded-lg border border-zinc-200 bg-[#f5f5f7] px-2.5 text-xs text-zinc-900 outline-none focus:border-[#007aff] dark:border-zinc-800 dark:bg-black dark:text-zinc-100 dark:focus:border-[#0a84ff]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              End Date
            </label>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 rounded-lg border border-zinc-200 bg-[#f5f5f7] px-2.5 text-xs text-zinc-900 outline-none focus:border-[#007aff] dark:border-zinc-800 dark:bg-black dark:text-zinc-100 dark:focus:border-[#0a84ff]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="h-9 cursor-pointer rounded-lg bg-[#007aff] px-4 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-[#0a84ff]"
          >
            Terapkan Rentang
          </button>
        </form>
      )}

      {errorText && (
        <div className="rounded-xl border border-red-300/70 bg-red-50 px-3.5 py-2.5 text-xs text-red-600 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-400">
          {errorText}
        </div>
      )}

      {operations.isEndMonth && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 sm:flex-row sm:items-center dark:border-zinc-800/90 dark:bg-[#121214]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#007aff]/10 text-[#007aff] dark:bg-[#0a84ff]/15 dark:text-[#0a84ff]">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Pengingat Akhir Bulan
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Waktunya melakukan rekapan transaksi bulan ini. Pastikan semua
                pembayaran sudah tervalidasi.
              </p>
            </div>
          </div>
          <a
            href="#report-engine"
            className="shrink-0 rounded-lg bg-[#007aff] px-3.5 py-1.5 text-center text-[11px] font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            Buat Rekap
          </a>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-zinc-200/90 pb-4 md:grid-cols-3 xl:grid-cols-6 dark:border-zinc-800/90">
        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Discount Spent
            </p>
            {operations.periodDiscountsDeltaPercent !== null && (
              <span
                className={
                  operations.periodDiscountsDeltaPercent >= 0
                    ? "text-[10px] font-medium tabular-nums text-emerald-500"
                    : "text-[10px] font-medium tabular-nums text-red-500"
                }
              >
                {operations.periodDiscountsDeltaPercent >= 0 ? "▲" : "▼"}
                {Math.abs(operations.periodDiscountsDeltaPercent)}%
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-[11px] text-[#007aff]/80 dark:text-[#0a84ff]/80">
              Rp
            </span>
            <span className="text-xl font-semibold leading-none tracking-tight text-zinc-900 dark:text-zinc-100">
              {formatCompactRpNumber(operations.periodDiscountsAmount)}
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Order Queue
            </p>
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-xl font-semibold leading-none tracking-tight text-zinc-900 dark:text-zinc-100">
              {operations.pendingOrders}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              trx
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Pending Balance
            </p>
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-[11px] text-amber-500/90">Rp</span>
            <span className="text-xl font-semibold leading-none tracking-tight text-zinc-900 dark:text-zinc-100">
              {formatCompactRpNumber(operations.activeReceivablesAmount)}
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Unrealized Income
            </p>
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-[11px] text-[#007aff]/80 dark:text-[#0a84ff]/80">
              Rp
            </span>
            <span className="text-xl font-semibold leading-none tracking-tight text-[#007aff] dark:text-[#0a84ff]">
              {formatCompactRpNumber(operations.unrealizedRevenueAmount)}
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Realized Today
            </p>
            {operations.todayRevenueDeltaPercent !== null && (
              <span
                className={
                  operations.todayRevenueDeltaPercent >= 0
                    ? "text-[10px] font-medium tabular-nums text-emerald-500"
                    : "text-[10px] font-medium tabular-nums text-red-500"
                }
              >
                {operations.todayRevenueDeltaPercent >= 0 ? "▲" : "▼"}
                {Math.abs(operations.todayRevenueDeltaPercent)}%
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-[11px] text-emerald-500/90">Rp</span>
            <span className="text-xl font-semibold leading-none tracking-tight text-zinc-900 dark:text-zinc-100">
              {formatCompactRpNumber(operations.todayRevenueAmount)}
            </span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-1">
            <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Today&apos;s Rentals
            </p>
            {operations.todayOrdersDeltaPercent !== null && (
              <span
                className={
                  operations.todayOrdersDeltaPercent >= 0
                    ? "text-[10px] font-medium tabular-nums text-emerald-500"
                    : "text-[10px] font-medium tabular-nums text-red-500"
                }
              >
                {operations.todayOrdersDeltaPercent >= 0 ? "▲" : "▼"}
                {Math.abs(operations.todayOrdersDeltaPercent)}%
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-xl font-semibold leading-none tracking-tight text-zinc-900 dark:text-zinc-100">
              {operations.todayOrdersCount}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              orders
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-zinc-200/90 pb-4 sm:grid-cols-5 dark:border-zinc-800/90">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Net Income
          </span>
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-base font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-100">
              Rp{formatCompactRpNumber(period.profit)}
            </span>
            {period.profitDeltaPercent !== null && (
              <span
                className={
                  period.profitDeltaPercent >= 0
                    ? "text-[10px] font-medium tabular-nums text-emerald-500"
                    : "text-[10px] font-medium tabular-nums text-red-500"
                }
              >
                {period.profitDeltaPercent >= 0 ? "+" : ""}
                {period.profitDeltaPercent}%
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Margin ROI
          </span>
          <span className="text-base font-semibold tabular-nums tracking-tight text-emerald-500">
            {period.profitMarginPercent !== null
              ? `${period.profitMarginPercent}%`
              : "0%"}
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Total Orders
          </span>
          <span className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {period.paidOrderCount}{" "}
            <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
              trx
            </span>
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Avg. AOV
          </span>
          <span className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            Rp{formatCompactRpNumber(operations.avgOrderValue)}
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Avg. Duration
          </span>
          <span className="text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {operations.avgDurationHours}{" "}
            <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
              jam
            </span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <StockAreaChart
          title="Net Income Analysis"
          dateRangeLabel={dateRangeLabel}
          categories={chartCategories}
          values={netSeries}
          prevValues={prevNetSeries}
          overallDelta={period.profitDeltaPercent}
          valuePrefix="Rp"
          formatValue={(val) => val.toLocaleString("id-ID")}
        />

        <StockAreaChart
          title="Order Traffic Pattern"
          dateRangeLabel={dateRangeLabel}
          categories={chartCategories}
          values={orderSeries}
          prevValues={prevOrderSeries}
          overallDelta={period.paymentCountDeltaPercent}
          valueSuffix="trx"
          formatValue={(val) => val.toLocaleString("id-ID")}
        />
      </div>

      <ActivityHeatmap
        year={data.heatmapYear}
        availableYears={data.availableYears}
        weeks={data.heatmapWeeks}
        totalOrders={data.heatmapTotalOrders}
        onSelectYear={(nextYear) => {
          setReportYear(nextYear);
          void loadDashboard({
            timeframe: data.timeframe,
            branchId: data.branchId,
            heatmapYear: nextYear,
            startDate: customStart,
            endDate: customEnd,
          });
        }}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <PaymentDonutChart methods={period.paymentMethods} />
        </div>
        <div className="lg:col-span-2">
          <TopUnitsTable items={data.topModels} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <LiveActivityTable items={data.activeRentals} />
        <TopTenantsTable items={data.topTenants} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TodayRealizedTable
          items={data.todayRealizedTransactions}
          todayRevenueAmount={operations.todayRevenueAmount}
        />
        <FleetOperationalCard
          operations={operations}
          purposeAnalytics={data.purposeAnalytics}
        />
      </div>

      <div
        id="report-engine"
        className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-zinc-200/80 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5 dark:border-zinc-800/80">
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Export Rekap Keuangan (.CSV)
            </h3>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Rekap arus kas bulanan & tahunan sesuai cakupan cabang akun Anda.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-[#f5f5f7] p-0.5 dark:border-zinc-800 dark:bg-black">
              <select
                aria-label="Bulan rekap"
                value={reportMonth}
                onChange={(e) => setReportMonth(Number(e.target.value))}
                className="h-8 cursor-pointer bg-transparent px-2 text-xs font-medium text-zinc-900 outline-none dark:text-zinc-100"
              >
                {MONTHS_ID.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {label}
                  </option>
                ))}
              </select>
              <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
              <select
                aria-label="Tahun rekap"
                value={reportYear}
                onChange={(e) => setReportYear(Number(e.target.value))}
                className="h-8 cursor-pointer bg-transparent px-2 text-xs font-medium text-zinc-900 outline-none dark:text-zinc-100"
              >
                {data.availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <a
              href={monthlyExportUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#007aff] px-4 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              <span>Rekap Bulanan</span>
              <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 md:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Rekap Tahunan {data.heatmapYear}
              </h4>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Seluruh transaksi pemasukan & pengeluaran selama tahun{" "}
                {data.heatmapYear}.
              </p>
            </div>
            <a
              href={yearlyExportUrl}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <span>Download CSV</span>
              <Download className="h-3 w-3" />
            </a>
          </div>

          <div className="flex items-center gap-3 md:border-l md:border-zinc-200/80 md:pl-4 dark:md:border-zinc-800/80">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#007aff]/10 text-[#007aff] dark:bg-[#0a84ff]/15 dark:text-[#0a84ff]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Format Excel / Numbers
              </h4>
              <p className="mt-0.5 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                File CSV rapi dengan filter cabang otomatis siap dibuka langsung
                di Excel, Apple Numbers, atau Google Sheets.
              </p>
            </div>
          </div>
        </div>
      </div>

      <BreakdownTransactionsCard
        items={data.breakdownOrders}
        dateRangeLabel={dateRangeLabel}
        exportUrl={periodExportUrl}
      />
    </div>
  );
}
