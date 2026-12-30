"use client";

import {
  AlertTriangle,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Download,
  MessageCircle,
  Plus,
  Smartphone,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import type { DashboardTimeframe } from "@/lib/dashboard-metrics";
import type { DashboardOverviewData } from "@/services/dashboard.service";
import { ActivityHeatmap } from "./activity-heatmap";
import {
  BreakdownTransactionsCard,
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
  { id: "7d", label: "7 Hari" },
  { id: "30d", label: "30 Hari" },
  { id: "mtd", label: "Bulan Ini" },
  { id: "90d", label: "3 Bulan" },
  { id: "ytd", label: "Tahun Ini" },
  { id: "all", label: "Semua" },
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
    return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}rb`;
  }
  return `${sign}${abs.toLocaleString("id-ID")}`;
}

function formatDateRangeLabel(
  timeframe: DashboardTimeframe,
  startIso: string,
  endIso: string
): string {
  if (timeframe === "all") {
    return "Semua Waktu";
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
  const [chartTab, setChartTab] = useState<"net" | "orders">("net");
  const [liveTab, setLiveTab] = useState<"active" | "today">("active");
  const [showDetails, setShowDetails] = useState(false);
  const [detailTab, setDetailTab] = useState<
    "breakdown" | "rankings" | "insights"
  >("breakdown");
  const [customOpen, setCustomOpen] = useState(
    initialData.timeframe === "custom"
  );
  const [customStart, setCustomStart] = useState(initialData.startDate);
  const [customEnd, setCustomEnd] = useState(initialData.endDate);
  const [reportMonth, setReportMonth] = useState(
    () => Number(initialData.endDate.slice(5, 7)) || 1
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

  const hasAlerts =
    operations.overdueOrders > 0 ||
    operations.pendingOrders > 0 ||
    operations.pickupsToday > 0 ||
    operations.returnsToday > 0 ||
    operations.unreadWaMessages > 0;

  return (
    <div className="space-y-4 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="rp-no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto">
          <Link
            href="/orders"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-[#007aff] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Buat Order</span>
          </Link>
          <Link
            href="/monitoring"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <CalendarRange className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Kalender</span>
          </Link>
          <Link
            href="/chat"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <MessageCircle className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Chat WA</span>
            {operations.unreadWaMessages > 0 && (
              <span className="rounded-full bg-[#007aff] px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-white dark:bg-[#0a84ff]">
                {operations.unreadWaMessages}
              </span>
            )}
          </Link>
          <Link
            href="/units"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Smartphone className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Stok Unit</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              className="h-8 cursor-pointer rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-800 outline-none dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-200"
            >
              <option value="">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Rentang waktu dashboard"
            value={
              data.timeframe === "1y"
                ? "ytd"
                : customOpen
                  ? "custom"
                  : data.timeframe
            }
            onChange={(e) => {
              const val = e.target.value as DashboardTimeframe;
              if (val === "custom") {
                setCustomOpen(true);
                return;
              }
              setCustomOpen(false);
              void loadDashboard({
                timeframe: val,
                branchId: data.branchId,
              });
            }}
            className="h-8 cursor-pointer rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-800 outline-none dark:border-zinc-800 dark:bg-[#121214] dark:text-zinc-200"
          >
            {PRESET_OPTIONS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Pilih Tanggal...</option>
          </select>

          {loading && <IosSpinner size="sm" label="Memuat dashboard" />}
        </div>
      </div>

      {customOpen && (
        <form
          onSubmit={handleApplyCustomRange}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200/90 bg-white p-3.5 sm:grid-cols-3 sm:items-end dark:border-zinc-800/90 dark:bg-[#121214]"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Dari Tanggal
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
              Sampai Tanggal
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
            Terapkan
          </button>
        </form>
      )}

      {errorText && (
        <div className="rounded-xl border border-red-300/70 bg-red-50 px-3.5 py-2.5 text-xs text-red-600 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-400">
          {errorText}
        </div>
      )}

      {hasAlerts && (
        <div className="rp-no-scrollbar flex items-center gap-2 overflow-x-auto rounded-2xl border border-zinc-200/90 bg-white px-3.5 py-2.5 text-xs dark:border-zinc-800/90 dark:bg-[#121214]">
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            Perlu Dicek:
          </span>

          {operations.overdueOrders > 0 && (
            <Link
              href="/monitoring"
              className="shrink-0 rounded-full bg-red-500/12 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-red-600 transition-opacity hover:opacity-80 dark:text-red-400"
            >
              {operations.overdueOrders} Telat Kembali
            </Link>
          )}
          {operations.pendingOrders > 0 && (
            <Link
              href="/orders"
              className="shrink-0 rounded-full bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-amber-700 transition-opacity hover:opacity-80 dark:text-amber-400"
            >
              {operations.pendingOrders} Menunggu Bayar
            </Link>
          )}
          {operations.pickupsToday > 0 && (
            <Link
              href="/monitoring"
              className="shrink-0 rounded-full bg-[#007aff]/12 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#007aff] transition-opacity hover:opacity-80 dark:bg-[#0a84ff]/15 dark:text-[#0a84ff]"
            >
              {operations.pickupsToday} Ambil Hari Ini
            </Link>
          )}
          {operations.returnsToday > 0 && (
            <Link
              href="/monitoring"
              className="shrink-0 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-700 transition-opacity hover:opacity-80 dark:text-emerald-400"
            >
              {operations.returnsToday} Kembali Hari Ini
            </Link>
          )}
          {operations.unreadWaMessages > 0 && (
            <Link
              href="/chat"
              className="shrink-0 rounded-full bg-zinc-200/80 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-zinc-800 transition-opacity hover:opacity-80 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {operations.unreadWaMessages} Pesan WA Baru
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/90 dark:bg-[#121214]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Pemasukan Bersih
            </p>
            {period.profitDeltaPercent !== null && (
              <span
                className={
                  period.profitDeltaPercent >= 0
                    ? "text-[10px] font-semibold tabular-nums text-emerald-500"
                    : "text-[10px] font-semibold tabular-nums text-red-500"
                }
              >
                {period.profitDeltaPercent >= 0 ? "▲" : "▼"}
                {Math.abs(period.profitDeltaPercent)}%
              </span>
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold leading-none tracking-tight tabular-nums text-zinc-900 dark:text-zinc-100">
            <span className="mr-0.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Rp
            </span>
            {formatCompactRpNumber(period.profit)}
          </p>
          <p className="mt-2 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            Hari ini Rp{formatCompactRpNumber(operations.todayRevenueAmount)} ·
            Margin {period.profitMarginPercent ?? 0}%
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/90 dark:bg-[#121214]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Order Terbayar
            </p>
            {period.paymentCountDeltaPercent !== null && (
              <span
                className={
                  period.paymentCountDeltaPercent >= 0
                    ? "text-[10px] font-semibold tabular-nums text-emerald-500"
                    : "text-[10px] font-semibold tabular-nums text-red-500"
                }
              >
                {period.paymentCountDeltaPercent >= 0 ? "▲" : "▼"}
                {Math.abs(period.paymentCountDeltaPercent)}%
              </span>
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold leading-none tracking-tight tabular-nums text-zinc-900 dark:text-zinc-100">
            {period.paidOrderCount}
            <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              order
            </span>
          </p>
          <p className="mt-2 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            Rata-rata Rp{formatCompactRpNumber(operations.avgOrderValue)} ·{" "}
            {operations.avgDurationHours} jam
          </p>
        </div>

        <Link
          href="/orders"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800/90 dark:bg-[#121214] dark:hover:border-zinc-700"
        >
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Tagihan Belum Lunas
          </p>
          <p className="mt-1.5 text-2xl font-semibold leading-none tracking-tight tabular-nums text-zinc-900 dark:text-zinc-100">
            <span className="mr-0.5 text-xs font-medium text-amber-500">
              Rp
            </span>
            {formatCompactRpNumber(operations.activeReceivablesAmount)}
          </p>
          <p className="mt-2 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {operations.unpaidOrderCount} transaksi aktif ·{" "}
            {operations.pendingOrders} baru
          </p>
        </Link>

        <Link
          href="/units"
          className="rounded-2xl border border-zinc-200/90 bg-white p-4 transition-colors hover:border-zinc-300 dark:border-zinc-800/90 dark:bg-[#121214] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Unit Siap Sewa
            </p>
            <span className="text-[10px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {operations.utilizationPercent}% terpakai
            </span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold leading-none tracking-tight tabular-nums text-emerald-500">
            {operations.availableUnits}
            <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              / {operations.totalUnits} unit
            </span>
          </p>
          <p className="mt-2 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {operations.rentedUnits} disewa · {operations.maintenanceUnits}{" "}
            servis
          </p>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-7">
          <div className="flex items-center justify-between px-0.5">
            <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setChartTab("net")}
                className={
                  chartTab === "net"
                    ? "cursor-pointer rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                    : "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Pemasukan
              </button>
              <button
                type="button"
                onClick={() => setChartTab("orders")}
                className={
                  chartTab === "orders"
                    ? "cursor-pointer rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                    : "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Jumlah Order
              </button>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {dateRangeLabel}
            </span>
          </div>

          {chartTab === "net" ? (
            <StockAreaChart
              title="Tren Pemasukan Bersih"
              dateRangeLabel={dateRangeLabel}
              categories={chartCategories}
              values={netSeries}
              prevValues={prevNetSeries}
              overallDelta={period.profitDeltaPercent}
              valuePrefix="Rp"
              formatValue={(val) => val.toLocaleString("id-ID")}
            />
          ) : (
            <StockAreaChart
              title="Tren Transaksi Order"
              dateRangeLabel={dateRangeLabel}
              categories={chartCategories}
              values={orderSeries}
              prevValues={prevOrderSeries}
              overallDelta={period.paymentCountDeltaPercent}
              valueSuffix="order"
              formatValue={(val) => val.toLocaleString("id-ID")}
            />
          )}
        </div>

        <div className="space-y-2 lg:col-span-5">
          <div className="flex items-center justify-between px-0.5">
            <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setLiveTab("active")}
                className={
                  liveTab === "active"
                    ? "cursor-pointer rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                    : "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Sedang Disewa ({data.activeRentals.length})
              </button>
              <button
                type="button"
                onClick={() => setLiveTab("today")}
                className={
                  liveTab === "today"
                    ? "cursor-pointer rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                    : "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Masuk Hari Ini ({data.todayRealizedTransactions.length})
              </button>
            </div>
          </div>

          {liveTab === "active" ? (
            <LiveActivityTable items={data.activeRentals} />
          ) : (
            <TodayRealizedTable
              items={data.todayRealizedTransactions}
              todayRevenueAmount={operations.todayRevenueAmount}
            />
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]">
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
        >
          <div>
            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Analitik Detail & Laporan ({data.breakdownOrders.length}{" "}
              transaksi)
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Rincian transaksi, unit & penyewa teratas, metode bayar, heatmap
              tahunan, dan export CSV.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
            <span>{showDetails ? "Tutup" : "Buka"}</span>
            {showDetails ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>

        {showDetails && (
          <div className="space-y-4 border-t border-zinc-200/80 p-4 dark:border-zinc-800/80">
            <div className="rp-no-scrollbar flex items-center gap-1 overflow-x-auto">
              <button
                type="button"
                onClick={() => setDetailTab("breakdown")}
                className={
                  detailTab === "breakdown"
                    ? "shrink-0 cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Rincian Transaksi ({data.breakdownOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setDetailTab("rankings")}
                className={
                  detailTab === "rankings"
                    ? "shrink-0 cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Unit & Penyewa Teratas
              </button>
              <button
                type="button"
                onClick={() => setDetailTab("insights")}
                className={
                  detailTab === "insights"
                    ? "shrink-0 cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Metode Bayar, Heatmap & Rekap CSV
              </button>
            </div>

            {detailTab === "breakdown" && (
              <BreakdownTransactionsCard
                items={data.breakdownOrders}
                dateRangeLabel={dateRangeLabel}
                exportUrl={periodExportUrl}
              />
            )}

            {detailTab === "rankings" && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <TopUnitsTable items={data.topModels} />
                <TopTenantsTable items={data.topTenants} />
              </div>
            )}

            {detailTab === "insights" && (
              <div className="space-y-4">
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

                  <div
                    id="report-engine"
                    className="flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 lg:col-span-2 dark:border-zinc-800/90 dark:bg-[#121214]"
                  >
                    <div>
                      <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Export Rekap Keuangan (.CSV)
                      </h3>
                      <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Diskon terpakai periode ini: Rp
                        {formatCompactRpNumber(
                          operations.periodDiscountsAmount
                        )}{" "}
                        · Potensi masuk: Rp
                        {formatCompactRpNumber(
                          operations.unrealizedRevenueAmount
                        )}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-[#f5f5f7] p-0.5 dark:border-zinc-800 dark:bg-black">
                          <select
                            aria-label="Bulan rekap"
                            value={reportMonth}
                            onChange={(e) =>
                              setReportMonth(Number(e.target.value))
                            }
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
                            onChange={(e) =>
                              setReportYear(Number(e.target.value))
                            }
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
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#007aff] px-3.5 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
                        >
                          <span>Rekap Bulanan</span>
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </div>

                      <a
                        href={yearlyExportUrl}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <span>Rekap Tahunan {data.heatmapYear}</span>
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
