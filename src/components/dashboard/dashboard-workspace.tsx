"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import {
  FilterDateInput,
  FilterSelect,
  FilterToolbar,
} from "@/components/ui/filter-controls";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { CRM_STATUS_TONE_BADGE } from "@/lib/crm-level";
import type { DashboardTimeframe } from "@/lib/dashboard-metrics";
import { formatRupiah } from "@/lib/format";
import type { DashboardOverviewData } from "@/services/dashboard.service";
import {
  DashboardLineChart,
  type LinePointMeta,
  type LineSeriesDef,
} from "./dashboard-line-chart";

interface DashboardWorkspaceProps {
  initialData: DashboardOverviewData;
}

const PRESET_OPTIONS: Array<{
  id: Exclude<DashboardTimeframe, "custom">;
  shortLabel: string;
  fullLabel: string;
}> = [
  { id: "7d", shortLabel: "7H", fullLabel: "7 Hari Terakhir" },
  { id: "30d", shortLabel: "30H", fullLabel: "30 Hari Terakhir" },
  { id: "90d", shortLabel: "90H", fullLabel: "90 Hari Terakhir" },
  { id: "mtd", shortLabel: "Bulan Ini", fullLabel: "Bulan Berjalan" },
  { id: "1y", shortLabel: "1T", fullLabel: "12 Bulan Terakhir" },
];

const GRANULARITY_LABEL: Record<string, string> = {
  day: "Harian",
  week: "Mingguan",
  month: "Bulanan",
};

function formatDeltaText(delta: number | null): string {
  if (delta === null) {
    return "Baru";
  }
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta}%`;
}

function formatIsoRangeLabel(startIso: string, endIso: string): string {
  const fmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} — ${endIso}`;
  }
  return `${fmt.format(start)} — ${fmt.format(end)}`;
}

function ProportionBar({
  percent,
  tone = "primary",
}: {
  percent: number;
  tone?: "primary" | "emerald";
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <svg
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="h-1.5 w-full overflow-hidden rounded-full"
    >
      <rect
        x={0}
        y={0}
        width={100}
        height={4}
        rx={2}
        className="fill-zinc-200 dark:fill-zinc-800"
      />
      {clamped > 0 && (
        <rect
          x={0}
          y={0}
          width={clamped}
          height={4}
          rx={2}
          className={
            tone === "emerald"
              ? "fill-emerald-600 dark:fill-emerald-500"
              : "fill-[#007aff] dark:fill-[#0a84ff]"
          }
        />
      )}
    </svg>
  );
}

export function DashboardWorkspace({ initialData }: DashboardWorkspaceProps) {
  const [data, setData] = useState<DashboardOverviewData>(initialData);
  const [customOpen, setCustomOpen] = useState(
    initialData.timeframe === "custom"
  );
  const [customStart, setCustomStart] = useState(initialData.startDate);
  const [customEnd, setCustomEnd] = useState(initialData.endDate);
  const [nominalMode, setNominalMode] = useState<"cashflow" | "profit">(
    "cashflow"
  );
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const activePreset = PRESET_OPTIONS.find(
    (item) => item.id === data.timeframe
  );
  const periodTitle = activePreset
    ? activePreset.fullLabel
    : formatIsoRangeLabel(data.startDate, data.endDate);
  const periodShort = activePreset ? activePreset.shortLabel : "Custom";
  const granularityText =
    GRANULARITY_LABEL[data.period.granularity] ?? "Harian";

  async function loadDashboard(paramsInput: {
    timeframe: DashboardTimeframe;
    branchId: number | null;
    startDate?: string;
    endDate?: string;
  }) {
    setLoading(true);
    setErrorText(null);
    try {
      const params = new URLSearchParams();
      params.set("timeframe", paramsInput.timeframe);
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

  const nominalPoints: LinePointMeta[] = period.series.map((pt) => ({
    key: pt.key,
    label: pt.label,
    shortLabel: pt.shortLabel,
    sublabel: `${pt.paymentCount} pembayaran`,
  }));

  const transactionPoints: LinePointMeta[] = period.series.map((pt) => ({
    key: pt.key,
    label: pt.label,
    shortLabel: pt.shortLabel,
    sublabel:
      pt.averagePayment > 0
        ? `Rata-rata ${formatRupiah(pt.averagePayment)}`
        : undefined,
  }));

  const nominalLines: LineSeriesDef[] =
    nominalMode === "cashflow"
      ? [
          {
            id: "income",
            label: "Pemasukan",
            tone: "emerald",
            values: period.series.map((pt) => pt.income),
            summaryValue: period.income,
            area: true,
          },
          {
            id: "expense",
            label: "Pengeluaran",
            tone: "zinc",
            values: period.series.map((pt) => pt.expense),
            summaryValue: period.expense,
            dashed: true,
          },
        ]
      : [
          {
            id: "profit",
            label: "Profit Bersih",
            tone: "blue",
            values: period.series.map((pt) => pt.profit),
            summaryValue: period.profit,
            area: true,
          },
        ];

  const transactionLines: LineSeriesDef[] = [
    {
      id: "payments",
      label: "Pembayaran Masuk",
      tone: "blue",
      values: period.series.map((pt) => pt.paymentCount),
      summaryValue: period.paymentCount,
      area: true,
    },
    {
      id: "orders",
      label: "Order Terbayar",
      tone: "amber",
      values: period.series.map((pt) => pt.paidOrderCount),
      summaryValue: period.paidOrderCount,
      dashed: true,
    },
  ];

  const cumulativeLines: LineSeriesDef[] = [
    {
      id: "cumulative",
      label: "Akumulasi Profit",
      tone: "emerald",
      values: period.series.map((pt) => pt.cumulativeProfit),
      summaryValue: period.profit,
      area: true,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            {PRESET_OPTIONS.map((option) => {
              const active = !customOpen && data.timeframe === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setCustomOpen(false);
                    void loadDashboard({
                      timeframe: option.id,
                      branchId: data.branchId,
                    });
                  }}
                  className={
                    active
                      ? "cursor-pointer whitespace-nowrap rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950"
                      : "cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  }
                >
                  {option.shortLabel}
                </button>
              );
            })}
            <button
              type="button"
              disabled={loading}
              onClick={() => setCustomOpen((prev) => !prev)}
              className={
                customOpen || data.timeframe === "custom"
                  ? "cursor-pointer whitespace-nowrap rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors dark:bg-zinc-100 dark:text-zinc-950"
                  : "cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }
            >
              Custom
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {loading && <IosSpinner size="sm" />}
            <FilterSelect
              aria-label="Filter cabang"
              disabled={loading}
              value={data.branchId ? String(data.branchId) : ""}
              onChange={(event) => {
                const nextBranch = event.target.value
                  ? Number(event.target.value)
                  : null;
                void loadDashboard({
                  timeframe: data.timeframe,
                  branchId: nextBranch,
                  startDate: data.startDate,
                  endDate: data.endDate,
                });
              }}
            >
              <option value="">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </FilterSelect>
          </div>
        </div>

        {customOpen && (
          <form onSubmit={handleApplyCustomRange}>
            <FilterToolbar className="items-end">
              <div className="flex min-w-0 flex-1 flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 space-y-1 sm:flex-none">
                  <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                    Dari
                  </label>
                  <FilterDateInput
                    required
                    value={customStart}
                    onChange={(event) => setCustomStart(event.target.value)}
                    className="w-full sm:w-auto"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-1 sm:flex-none">
                  <label className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                    Sampai
                  </label>
                  <FilterDateInput
                    required
                    value={customEnd}
                    onChange={(event) => setCustomEnd(event.target.value)}
                    className="w-full sm:w-auto"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="h-8 w-full cursor-pointer rounded-lg bg-[#007aff] px-3 text-xs font-medium text-white disabled:opacity-50 dark:bg-[#0a84ff] sm:w-auto"
                >
                  Terapkan
                </button>
              </div>
            </FilterToolbar>
          </form>
        )}

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {formatIsoRangeLabel(data.startDate, data.endDate)} · Skala{" "}
          {granularityText} · Berbasis waktu pembayaran
        </p>
      </div>

      {errorText && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {errorText}
        </p>
      )}

      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        <Link
          href="/finance"
          className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Profit Bersih
            </span>
            <span
              className={
                period.profitDeltaPercent !== null &&
                period.profitDeltaPercent < 0
                  ? "text-[11px] font-medium tabular-nums text-red-600 dark:text-red-400"
                  : "text-[11px] font-medium tabular-nums text-emerald-600 dark:text-emerald-400"
              }
            >
              {formatDeltaText(period.profitDeltaPercent)}
            </span>
          </div>
          <p
            className={
              period.profit >= 0
                ? "mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums sm:text-xl"
                : "mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums text-red-600 dark:text-red-400 sm:text-xl"
            }
          >
            {formatRupiah(period.profit)}
          </p>
          <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {period.profitMarginPercent !== null
              ? `Margin ${period.profitMarginPercent}%`
              : "Sesuai tanggal bayar"}
          </p>
        </Link>

        <Link
          href="/finance"
          className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Pemasukan Masuk
            </span>
            <span
              className={
                period.incomeDeltaPercent !== null &&
                period.incomeDeltaPercent < 0
                  ? "text-[11px] font-medium tabular-nums text-red-600 dark:text-red-400"
                  : "text-[11px] font-medium tabular-nums text-emerald-600 dark:text-emerald-400"
              }
            >
              {formatDeltaText(period.incomeDeltaPercent)}
            </span>
          </div>
          <p className="mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
            {formatRupiah(period.income)}
          </p>
          <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {period.paymentCount} pembayaran · {period.paidOrderCount} order
          </p>
        </Link>

        <Link
          href="/finance"
          className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Pengeluaran
            </span>
            <span className="text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {formatDeltaText(period.expenseDeltaPercent)}
            </span>
          </div>
          <p className="mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums sm:text-xl">
            {formatRupiah(period.expense)}
          </p>
          <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Operasional & refund
          </p>
        </Link>

        <Link
          href="/orders"
          className="min-w-0 rounded-2xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Piutang Aktif
            </span>
            <span className="text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {operations.unpaidOrderCount} order
            </span>
          </div>
          <p
            className={
              operations.activeReceivablesAmount > 0
                ? "mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400 sm:text-xl"
                : "mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums sm:text-xl"
            }
          >
            {formatRupiah(operations.activeReceivablesAmount)}
          </p>
          <p className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Sisa tagihan belum lunas
          </p>
        </Link>
      </section>

      <DashboardLineChart
        title={
          nominalMode === "cashflow"
            ? "Arus Kas Pembayaran (Nominal)"
            : "Tren Profit Bersih (Nominal)"
        }
        subtitle={`${periodTitle} · ${granularityText}`}
        points={nominalPoints}
        lines={nominalLines}
        valueFormat="currency"
        height={232}
        minPointSpacing={54}
        emptyText="Belum ada pemasukan atau pengeluaran pada rentang ini."
        headerRight={
          <div className="inline-flex rounded-xl bg-[#f5f5f7] p-0.5 dark:bg-black">
            <button
              type="button"
              onClick={() => setNominalMode("cashflow")}
              className={
                nominalMode === "cashflow"
                  ? "cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                  : "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              Arus Kas
            </button>
            <button
              type="button"
              onClick={() => setNominalMode("profit")}
              className={
                nominalMode === "profit"
                  ? "cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                  : "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              Profit
            </button>
          </div>
        }
      />

      <section className="grid gap-3 lg:grid-cols-2 sm:gap-4">
        <DashboardLineChart
          title="Volume Transaksi Pembayaran"
          subtitle={`${periodTitle} · Delta ${formatDeltaText(period.paymentCountDeltaPercent)}`}
          points={transactionPoints}
          lines={transactionLines}
          valueFormat="count"
          height={208}
          minPointSpacing={48}
          emptyText="Belum ada transaksi pembayaran pada rentang ini."
        />

        <DashboardLineChart
          title="Akumulasi Profit Bersih"
          subtitle={`${periodTitle} · Pertumbuhan kumulatif`}
          points={nominalPoints}
          lines={cumulativeLines}
          valueFormat="currency"
          height={208}
          minPointSpacing={48}
          emptyText="Belum ada pergerakan kas pada rentang ini."
        />
      </section>

      <section className="grid gap-3 lg:grid-cols-12 sm:gap-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
            <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
              Indikator Operasional
            </h2>
            <Link
              href="/monitoring"
              className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
            >
              Monitoring
            </Link>
          </div>

          <div className="mt-3 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-700 dark:text-zinc-200">
                  Utilisasi Armada
                </span>
                <span className="font-semibold tabular-nums">
                  {operations.utilizationPercent}% ({operations.rentedUnits}/
                  {Math.max(
                    0,
                    operations.totalUnits - operations.maintenanceUnits
                  )}
                  )
                </span>
              </div>
              <ProportionBar percent={operations.utilizationPercent} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>Siap disewa: {operations.availableUnits}</span>
                <span>Sedang disewa: {operations.rentedUnits}</span>
                <span>Perawatan: {operations.maintenanceUnits}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800 sm:grid-cols-4">
              <Link
                href="/monitoring"
                className="rounded-xl bg-[#f5f5f7] px-3 py-2.5 transition-colors hover:bg-zinc-200/70 dark:bg-black dark:hover:bg-zinc-900"
              >
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Ambil Hari Ini
                </p>
                <p className="mt-0.5 text-base font-semibold tabular-nums">
                  {operations.pickupsToday}
                </p>
              </Link>
              <Link
                href="/monitoring"
                className="rounded-xl bg-[#f5f5f7] px-3 py-2.5 transition-colors hover:bg-zinc-200/70 dark:bg-black dark:hover:bg-zinc-900"
              >
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Kembali Hari Ini
                </p>
                <p className="mt-0.5 text-base font-semibold tabular-nums">
                  {operations.returnsToday}
                </p>
              </Link>
              <Link
                href="/orders"
                className="rounded-xl bg-[#f5f5f7] px-3 py-2.5 transition-colors hover:bg-zinc-200/70 dark:bg-black dark:hover:bg-zinc-900"
              >
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Terlambat
                </p>
                <p
                  className={
                    operations.overdueOrders > 0
                      ? "mt-0.5 text-base font-semibold tabular-nums text-red-600 dark:text-red-400"
                      : "mt-0.5 text-base font-semibold tabular-nums"
                  }
                >
                  {operations.overdueOrders}
                </p>
              </Link>
              <Link
                href="/chat"
                className="rounded-xl bg-[#f5f5f7] px-3 py-2.5 transition-colors hover:bg-zinc-200/70 dark:bg-black dark:hover:bg-zinc-900"
              >
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  WA Belum Dibaca
                </p>
                <p className="mt-0.5 text-base font-semibold tabular-nums">
                  {operations.unreadWaMessages}
                </p>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-zinc-200 pt-3 text-xs dark:border-zinc-800">
              <div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Rata-rata Bayar
                </p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatRupiah(period.averagePaymentValue)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Chat Mode Admin
                </p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {operations.humanTakeoverChats}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                  Total Penyewa
                </p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {operations.totalCustomers}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
            <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
              Metode Pembayaran
            </h2>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {periodShort}
            </span>
          </div>

          {period.paymentMethods.length > 0 ? (
            <div className="mt-3 space-y-3">
              {period.paymentMethods.map((item) => (
                <div key={item.methodName} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium">
                      {item.methodName}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatRupiah(item.amount)}
                    </span>
                  </div>
                  <ProportionBar percent={item.sharePercent} tone="emerald" />
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>{item.count} transaksi</span>
                    <span className="tabular-nums">{item.sharePercent}%</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada pembayaran masuk pada periode ini.
            </p>
          )}
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-2 sm:gap-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
            <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
              Performa Cabang ({periodShort})
            </h2>
            <Link
              href="/units"
              className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
            >
              Kelola
            </Link>
          </div>
          <div className="mt-2 divide-y divide-zinc-200 text-xs dark:divide-zinc-800">
            {period.branchBreakdown.map((branch) => (
              <div
                key={branch.branchId}
                className="flex items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{branch.branchName}</p>
                  <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    Masuk {formatRupiah(branch.income)} · Keluar{" "}
                    {formatRupiah(branch.expense)}
                  </p>
                </div>
                <span
                  className={
                    branch.profit >= 0
                      ? "shrink-0 font-semibold tabular-nums"
                      : "shrink-0 font-semibold tabular-nums text-red-600 dark:text-red-400"
                  }
                >
                  {formatRupiah(branch.profit)}
                </span>
              </div>
            ))}
            {period.branchBreakdown.length === 0 && (
              <p className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                Belum ada cabang terdaftar.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
            <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
              Model Terlaris ({periodShort})
            </h2>
            <Link
              href="/promos"
              className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
            >
              Promo ({operations.activePromoCount})
            </Link>
          </div>
          <div className="mt-2 divide-y divide-zinc-200 text-xs dark:divide-zinc-800">
            {data.topModels.map((item) => (
              <div
                key={item.modelId}
                className="flex items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.modelName}</p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {item.paidOrders} order terbayar
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatRupiah(item.revenueAmount)}
                </span>
              </div>
            ))}
            {data.topModels.length === 0 && (
              <p className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                Belum ada pembayaran unit pada periode ini.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-2.5 dark:border-zinc-800">
          <div>
            <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
              Analisis Tujuan Sewa ({periodShort})
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {data.purposeAnalytics.totalTaggedOrders} order terkategori
              {data.purposeAnalytics.totalUntaggedOrders > 0
                ? ` · ${data.purposeAnalytics.totalUntaggedOrders} belum dikategorikan`
                : ""}
            </p>
          </div>
          <Link
            href="/settings/crm"
            className="shrink-0 text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
          >
            Atur Kategori
          </Link>
        </div>

        {data.purposeAnalytics.rows.length > 0 ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.purposeAnalytics.rows.map((row) => (
              <div
                key={row.code}
                className="space-y-1.5 rounded-xl bg-[#f5f5f7] p-3 dark:bg-black"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`truncate rounded-md px-2 py-0.5 text-[11px] font-semibold ${CRM_STATUS_TONE_BADGE[row.colorTone]}`}
                  >
                    {row.label}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums">
                    {formatRupiah(row.revenue)}
                  </span>
                </div>
                <ProportionBar percent={row.sharePercent} />
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>{row.orderCount} order</span>
                  <span className="tabular-nums">{row.sharePercent}%</span>
                </div>
                {row.topModelName && (
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    Unit favorit: {row.topModelName}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada data tujuan sewa pada periode ini.
          </p>
        )}
      </section>
    </div>
  );
}
