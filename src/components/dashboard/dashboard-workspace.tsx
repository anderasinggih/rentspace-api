"use client";

import {
  CalendarRange,
  ChevronDown,
  ChevronUp,
  Download,
  MessageCircle,
  Plus,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import type { DashboardTimeframe } from "@/lib/dashboard-metrics";
import { formatRupiah } from "@/lib/format";
import type { DashboardOverviewData } from "@/services/dashboard.service";
import { ActivityHeatmap } from "./activity-heatmap";
import {
  BreakdownTransactionsCard,
  LedgerFeedList,
  LiveActivityList,
  TopTenantsTable,
  TopUnitsTable,
} from "./dashboard-tables";
import { PaymentDonutChart } from "./payment-donut-chart";
import { QuickCashSheet } from "./quick-cash-sheet";
import { StockAreaChart } from "./stock-area-chart";

interface DashboardWorkspaceProps {
  initialData: DashboardOverviewData;
  canWriteFinance?: boolean;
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

export function DashboardWorkspace({
  initialData,
  canWriteFinance = true,
}: DashboardWorkspaceProps) {
  const [data, setData] = useState<DashboardOverviewData>(initialData);
  const [chartTab, setChartTab] = useState<"net" | "orders">("net");
  const [sideTab, setSideTab] = useState<"ledger" | "active">("ledger");
  const [quickCashOpen, setQuickCashOpen] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [reportTab, setReportTab] = useState<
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
        setErrorText(payload.error ?? "Gagal memuat dashboard.");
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
  const isProfitNegative = period.profit < 0;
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

  const activeBranchObj =
    data.branches.find((b) => b.id === data.branchId) ?? null;
  const activeBranchName = activeBranchObj
    ? `${activeBranchObj.code} · ${activeBranchObj.name}`
    : "Semua Cabang";

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {data.branches.length > 1 && (
            <select
              aria-label="Filter cabang"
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
              className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.code} · {branch.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Periode waktu"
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
            className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
          >
            {PRESET_OPTIONS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
            <option value="custom">Pilih Tanggal...</option>
          </select>

          {loading && <IosSpinner size="sm" label="Memuat" />}
        </div>

        <div className="rp-no-scrollbar flex max-w-full items-center gap-2 overflow-x-auto">
          <Link
            href="/orders"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Order Baru</span>
          </Link>
          <Link
            href="/monitoring"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-200/85 px-3.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <CalendarRange className="h-3.5 w-3.5" />
            <span>Jadwal</span>
          </Link>
          {canWriteFinance ? (
            <button
              type="button"
              onClick={() => setQuickCashOpen(true)}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-200/85 px-3.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Catat Kas</span>
            </button>
          ) : (
            <Link
              href="/finance"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-200/85 px-3.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Keuangan</span>
            </Link>
          )}
          <Link
            href="/chat"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-200/85 px-3.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>
              Chat WA
              {operations.unreadWaMessages > 0
                ? ` (${operations.unreadWaMessages})`
                : ""}
            </span>
          </Link>
        </div>
      </div>

      {customOpen && (
        <form
          onSubmit={handleApplyCustomRange}
          className="grid grid-cols-1 gap-3 border-b border-zinc-200 pb-4 sm:grid-cols-3 sm:items-end dark:border-zinc-800"
        >
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Dari
            </label>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 rounded-xl bg-zinc-200/70 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Sampai
            </label>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 rounded-xl bg-zinc-200/70 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="h-9 cursor-pointer rounded-xl bg-[#007aff] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-[#0a84ff]"
          >
            Terapkan
          </button>
        </form>
      )}

      {errorText && (
        <p className="rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
          {errorText}
        </p>
      )}

      <section className="space-y-5 border-b border-zinc-200/90 pb-6 dark:border-zinc-800/90">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Laba Bersih · {activeBranchName} · {dateRangeLabel}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <p
                className={
                  isProfitNegative
                    ? "text-4xl font-bold tracking-tight tabular-nums text-red-600 sm:text-5xl dark:text-red-400"
                    : "text-4xl font-bold tracking-tight tabular-nums text-emerald-600 sm:text-5xl dark:text-emerald-400"
                }
              >
                {formatRupiah(period.profit)}
              </p>
              {period.profitDeltaPercent !== null && (
                <span
                  className={
                    period.profitDeltaPercent < 0
                      ? "text-sm font-semibold tabular-nums text-red-600 dark:text-red-400"
                      : "text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {period.profitDeltaPercent >= 0 ? "+" : ""}
                  {period.profitDeltaPercent}%
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Uang Masuk
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                +{formatRupiah(period.income)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Uang Keluar
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-red-600 dark:text-red-400">
                -{formatRupiah(period.expense)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-3 pt-1 sm:grid-cols-4">
          <Link href="/orders" className="group block">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Order Terbayar
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-zinc-900 group-hover:text-[#007aff] dark:text-zinc-100 dark:group-hover:text-[#0a84ff]">
              {period.paidOrderCount}
            </p>
          </Link>

          <Link href="/orders" className="group block">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Belum Lunas
            </p>
            <p
              className={
                operations.activeReceivablesAmount > 0
                  ? "mt-0.5 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400"
                  : "mt-0.5 text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
              }
            >
              {formatRupiah(operations.activeReceivablesAmount)}
            </p>
          </Link>

          <Link href="/units" className="group block">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Unit Siap Sewa
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {operations.availableUnits}{" "}
              <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
                / {operations.totalUnits}
              </span>
            </p>
          </Link>

          <Link href="/monitoring" className="group block">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Sedang Disewa
            </p>
            <p className="mt-0.5 text-xl font-bold tabular-nums text-[#007aff] dark:text-[#0a84ff]">
              {operations.rentedUnits}
              {operations.overdueOrders > 0 && (
                <span className="ml-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  ({operations.overdueOrders} telat)
                </span>
              )}
            </p>
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-8 border-b border-zinc-200/90 pb-6 lg:grid-cols-12 dark:border-zinc-800/90">
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setChartTab("net")}
                className={
                  chartTab === "net"
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Pemasukan
              </button>
              <button
                type="button"
                onClick={() => setChartTab("orders")}
                className={
                  chartTab === "orders"
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Order
              </button>
            </div>
          </div>

          {chartTab === "net" ? (
            <StockAreaChart
              title="Grafik Pemasukan Bersih"
              categories={chartCategories}
              values={netSeries}
              prevValues={prevNetSeries}
              overallDelta={period.profitDeltaPercent}
              valuePrefix="Rp"
              formatValue={(val) => val.toLocaleString("id-ID")}
            />
          ) : (
            <StockAreaChart
              title="Grafik Jumlah Order"
              categories={chartCategories}
              values={orderSeries}
              prevValues={prevOrderSeries}
              overallDelta={period.paymentCountDeltaPercent}
              valueSuffix="order"
              formatValue={(val) => val.toLocaleString("id-ID")}
            />
          )}
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setSideTab("ledger")}
                className={
                  sideTab === "ledger"
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Catatan Keuangan
              </button>
              <button
                type="button"
                onClick={() => setSideTab("active")}
                className={
                  sideTab === "active"
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                }
              >
                Sedang Disewa ({data.activeRentals.length})
              </button>
            </div>

            <Link
              href={sideTab === "ledger" ? "/finance" : "/monitoring"}
              className="text-xs font-semibold text-[#007aff] dark:text-[#0a84ff]"
            >
              Semua
            </Link>
          </div>

          {sideTab === "ledger" ? (
            <LedgerFeedList
              items={data.recentLedgerEntries}
              showBranch={data.branchId === null && data.branches.length > 1}
            />
          ) : (
            <LiveActivityList items={data.activeRentals} />
          )}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowReports((prev) => !prev)}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl bg-zinc-200/85 px-4 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <span>
              {showReports ? "Sembunyikan Laporan" : "Laporan & Analitik"}
            </span>
            {showReports ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {!showReports && (
            <a
              href={periodExportUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </a>
          )}
        </div>

        {showReports && (
          <div className="space-y-5">
            <div className="rp-no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setReportTab("breakdown")}
                className={
                  reportTab === "breakdown"
                    ? "shrink-0 cursor-pointer rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer rounded-xl bg-zinc-200/75 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                }
              >
                Transaksi ({data.breakdownOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setReportTab("rankings")}
                className={
                  reportTab === "rankings"
                    ? "shrink-0 cursor-pointer rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer rounded-xl bg-zinc-200/75 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                }
              >
                Unit & Penyewa
              </button>
              <button
                type="button"
                onClick={() => setReportTab("insights")}
                className={
                  reportTab === "insights"
                    ? "shrink-0 cursor-pointer rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "shrink-0 cursor-pointer rounded-xl bg-zinc-200/75 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                }
              >
                Heatmap & Rekap
              </button>
            </div>

            {reportTab === "breakdown" && (
              <BreakdownTransactionsCard
                items={data.breakdownOrders}
                exportUrl={periodExportUrl}
              />
            )}

            {reportTab === "rankings" && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                <TopUnitsTable items={data.topModels} />
                <TopTenantsTable items={data.topTenants} />
              </div>
            )}

            {reportTab === "insights" && (
              <div className="space-y-5">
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

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <div className="lg:col-span-1">
                    <PaymentDonutChart methods={period.paymentMethods} />
                  </div>

                  <div className="flex flex-col justify-between gap-4 border-t border-zinc-200/80 pt-4 lg:col-span-2 lg:border-t-0 lg:pt-0 dark:border-zinc-800/80">
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Unduh Rekap Kas
                    </h3>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        aria-label="Bulan rekap"
                        value={reportMonth}
                        onChange={(e) => setReportMonth(Number(e.target.value))}
                        className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        {MONTHS_ID.map((label, idx) => (
                          <option key={label} value={idx + 1}>
                            {label}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Tahun rekap"
                        value={reportYear}
                        onChange={(e) => setReportYear(Number(e.target.value))}
                        className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                      >
                        {data.availableYears.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>

                      <a
                        href={monthlyExportUrl}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#007aff] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Rekap Bulanan</span>
                      </a>

                      <a
                        href={yearlyExportUrl}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Rekap {data.heatmapYear}</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <QuickCashSheet
        open={quickCashOpen}
        onOpenChange={setQuickCashOpen}
        branches={data.branches}
        defaultBranchId={data.branchId}
        categories={data.financeCategories}
        onSaved={() =>
          loadDashboard({
            timeframe: data.timeframe,
            branchId: data.branchId,
            startDate: customStart,
            endDate: customEnd,
          })
        }
      />
    </div>
  );
}
