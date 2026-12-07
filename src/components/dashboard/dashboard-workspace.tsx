"use client";

import Link from "next/link";
import { useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import type { DashboardTimeframe } from "@/lib/dashboard-metrics";
import { formatRupiah } from "@/lib/format";
import type { DashboardOverviewData } from "@/services/dashboard.service";
import { DashboardChart } from "./dashboard-chart";

interface DashboardWorkspaceProps {
  initialData: DashboardOverviewData;
}

const TIMEFRAME_OPTIONS: Array<{
  id: DashboardTimeframe;
  shortLabel: string;
  fullLabel: string;
}> = [
  { id: "7d", shortLabel: "7H", fullLabel: "7 Hari Terakhir" },
  { id: "30d", shortLabel: "30H", fullLabel: "30 Hari Terakhir" },
  { id: "90d", shortLabel: "90H", fullLabel: "90 Hari Terakhir" },
  { id: "mtd", shortLabel: "Bulan Ini", fullLabel: "Bulan Berjalan" },
  { id: "1y", shortLabel: "1T", fullLabel: "12 Bulan Terakhir" },
];

function formatDeltaText(delta: number | null): string {
  if (delta === null) {
    return "Baru";
  }
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta}%`;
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
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const activeTimeframeMeta =
    TIMEFRAME_OPTIONS.find((item) => item.id === data.timeframe) ??
    TIMEFRAME_OPTIONS[1];

  async function loadDashboard(
    nextTimeframe: DashboardTimeframe,
    nextBranchId: number | null
  ) {
    setLoading(true);
    setErrorText(null);
    try {
      const params = new URLSearchParams();
      params.set("timeframe", nextTimeframe);
      if (nextBranchId) {
        params.set("branchId", String(nextBranchId));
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
    } catch {
      setErrorText("Koneksi terputus saat memuat dashboard.");
    } finally {
      setLoading(false);
    }
  }

  const { period, operations } = data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          {TIMEFRAME_OPTIONS.map((option) => {
            const active = data.timeframe === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={loading}
                onClick={() => void loadDashboard(option.id, data.branchId)}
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
        </div>

        <div className="flex items-center gap-2">
          {loading && <IosSpinner size="sm" />}
          <select
            aria-label="Filter cabang"
            disabled={loading}
            value={data.branchId ? String(data.branchId) : ""}
            onChange={(event) => {
              const nextBranch = event.target.value
                ? Number(event.target.value)
                : null;
              void loadDashboard(data.timeframe, nextBranch);
            }}
            className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100"
          >
            <option value="">Semua Cabang</option>
            {data.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>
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
            Biaya operasional & refund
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

      <DashboardChart
        series={period.series}
        totalIncome={period.income}
        totalExpense={period.expense}
        totalProfit={period.profit}
        totalPaymentCount={period.paymentCount}
        timeframeLabel={activeTimeframeMeta.fullLabel}
      />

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
                  {Math.max(0, operations.totalUnits - operations.maintenanceUnits)})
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
              {activeTimeframeMeta.shortLabel}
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
              Performa Cabang ({activeTimeframeMeta.shortLabel})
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
              Model Terlaris ({activeTimeframeMeta.shortLabel})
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
    </div>
  );
}
