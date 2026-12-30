"use client";

import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CRM_STATUS_TONE_BADGE } from "@/lib/crm-level";
import { formatRupiah } from "@/lib/format";
import { getCustomerProfileHref, getOrderInvoiceHref } from "@/lib/route-slugs";
import type {
  DashboardActiveRentalItem,
  DashboardBreakdownOrderItem,
  DashboardOverviewData,
  DashboardTodayTransactionItem,
  DashboardTopModelItem,
  DashboardTopTenantItem,
} from "@/services/dashboard.service";

const STATUS_BADGE_MAP: Record<string, string> = {
  completed: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  done: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  rent: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  paid: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  cancel: "bg-red-500/10 text-red-600 dark:text-red-400",
};

function getStatusBadgeClass(code: string): string {
  return (
    STATUS_BADGE_MAP[code] ??
    "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
  );
}

export function TopUnitsTable({ items }: { items: DashboardTopModelItem[] }) {
  return (
    <div className="flex h-auto flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white md:h-[260px] dark:border-zinc-800/90 dark:bg-[#121214]">
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Top Performing Units
        </h3>
        <Link
          href="/units"
          className="text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
        >
          Kelola Unit
        </Link>
      </div>
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-zinc-200/80 bg-white text-[11px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:bg-[#121214] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Unit</th>
              <th className="px-4 py-2.5 text-center font-medium">Disewa</th>
              <th className="px-4 py-2.5 text-right font-medium">
                Net Revenue
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  Belum ada pendapatan unit pada periode ini.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr
                  key={item.modelId}
                  className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                >
                  <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                    {item.modelName}
                  </td>
                  <td className="px-4 py-2.5 text-center tabular-nums text-zinc-500 dark:text-zinc-400">
                    {item.paidOrders}x
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatRupiah(item.revenueAmount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LiveActivityTable({
  items,
}: {
  items: DashboardActiveRentalItem[];
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]">
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Live Activity Monitor
        </h3>
        <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {items.length} aktif
        </span>
      </div>
      <div className="overflow-x-auto md:max-h-[300px]">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-zinc-200/80 bg-white text-[11px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:bg-[#121214] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Unit</th>
              <th className="px-4 py-2.5 font-medium">Penyewa</th>
              <th className="px-4 py-2.5 text-right font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  Tidak ada unit yang sedang disewa saat ini.
                </td>
              </tr>
            ) : (
              items.map((rental) => (
                <tr
                  key={rental.id}
                  className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {rental.unitLabels.map((label, idx) => (
                        <span
                          key={`${rental.id}-${idx}`}
                          className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <Link
                      href={getOrderInvoiceHref(rental.bookingCode)}
                      className="font-medium text-zinc-900 hover:text-[#007aff] dark:text-zinc-100 dark:hover:text-[#0a84ff]"
                    >
                      {rental.customerFirstName}
                    </Link>
                    <p className="mt-0.5 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      s/d {rental.endAtLabel}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <span
                      className={
                        rental.isOverdue
                          ? "inline-block rounded-full bg-red-500/12 px-2 py-0.5 text-[10px] font-medium text-red-500"
                          : "inline-block rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {rental.isOverdue ? "Telat" : "Disewa"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TopTenantsTable({ items }: { items: DashboardTopTenantItem[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]">
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Top Active Tenants
        </h3>
        <Link
          href="/customers"
          className="text-[11px] font-medium text-[#007aff] hover:underline dark:text-[#0a84ff]"
        >
          Semua Penyewa
        </Link>
      </div>
      <div className="overflow-y-auto md:max-h-[300px]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-zinc-200/80 bg-white text-[11px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:bg-[#121214] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Penyewa</th>
              <th className="px-4 py-2.5 text-center font-medium">Freq</th>
              <th className="px-4 py-2.5 text-right font-medium">Spent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  Belum ada transaksi penyewa pada periode ini.
                </td>
              </tr>
            ) : (
              items.map((tenant) => (
                <tr
                  key={tenant.customerId}
                  className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                >
                  <td className="px-4 py-2.5">
                    <Link
                      href={getCustomerProfileHref(tenant.phone)}
                      className="font-medium text-zinc-900 hover:text-[#007aff] dark:text-zinc-100 dark:hover:text-[#0a84ff]"
                    >
                      {tenant.name}
                    </Link>
                    <p className="mt-0.5 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {tenant.phone}
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-center tabular-nums text-zinc-500 dark:text-zinc-400">
                    {tenant.orderCount}x
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatRupiah(tenant.totalSpent)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TodayRealizedTable({
  items,
  todayRevenueAmount,
}: {
  items: DashboardTodayTransactionItem[];
  todayRevenueAmount: number;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]">
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Realized Today Transactions
        </h3>
        <span className="text-[11px] font-medium tabular-nums text-emerald-500">
          {formatRupiah(todayRevenueAmount)}
        </span>
      </div>
      <div className="overflow-x-auto md:max-h-[300px]">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-zinc-200/80 bg-white text-[11px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:bg-[#121214] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Waktu</th>
              <th className="px-4 py-2.5 font-medium">Penyewa</th>
              <th className="px-4 py-2.5 text-right font-medium">Nominal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  Belum ada pembayaran masuk hari ini.
                </td>
              </tr>
            ) : (
              items.map((tx) => (
                <tr
                  key={tx.id}
                  className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                >
                  <td className="px-4 py-2.5 tabular-nums text-zinc-500 dark:text-zinc-400">
                    {tx.timeLabel}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link
                      href={getOrderInvoiceHref(tx.bookingCode)}
                      className="block max-w-[140px] truncate font-medium text-zinc-900 hover:text-[#007aff] dark:text-zinc-100 dark:hover:text-[#0a84ff]"
                    >
                      {tx.customerFirstName}
                    </Link>
                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                      {tx.methodName}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatRupiah(tx.amount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FleetOperationalCard({
  operations,
  purposeAnalytics,
}: {
  operations: DashboardOverviewData["operations"];
  purposeAnalytics: DashboardOverviewData["purposeAnalytics"];
}) {
  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]">
      <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800/80">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Status Armada & Operasional
        </h3>
        <span className="text-[11px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
          Utilisasi {operations.utilizationPercent}%
        </span>
      </div>

      <div className="grid grid-cols-3 divide-x divide-zinc-200/70 border-b border-zinc-200/70 dark:divide-zinc-800/70 dark:border-zinc-800/70">
        <div className="px-4 py-3">
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Tersedia
          </p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-500">
            {operations.availableUnits}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Disewa
          </p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#007aff] dark:text-[#0a84ff]">
            {operations.rentedUnits}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Servis / Off
          </p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {operations.maintenanceUnits}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 border-b border-zinc-200/70 px-4 py-3 text-xs dark:border-zinc-800/70">
        <Link
          href="/monitoring"
          className="rounded-lg bg-zinc-50 px-2.5 py-2 transition-colors hover:bg-zinc-100 dark:bg-zinc-900/70 dark:hover:bg-zinc-800/80"
        >
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Ambil Hari Ini
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {operations.pickupsToday}
          </p>
        </Link>
        <Link
          href="/monitoring"
          className="rounded-lg bg-zinc-50 px-2.5 py-2 transition-colors hover:bg-zinc-100 dark:bg-zinc-900/70 dark:hover:bg-zinc-800/80"
        >
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Kembali / Telat
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {operations.returnsToday}
            {operations.overdueOrders > 0 && (
              <span className="ml-1 text-red-500">
                ({operations.overdueOrders})
              </span>
            )}
          </p>
        </Link>
        <Link
          href="/chat"
          className="rounded-lg bg-zinc-50 px-2.5 py-2 transition-colors hover:bg-zinc-100 dark:bg-zinc-900/70 dark:hover:bg-zinc-800/80"
        >
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            WA Unread
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {operations.unreadWaMessages}
          </p>
        </Link>
      </div>

      <div className="px-4 py-3">
        <p className="mb-2 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
          Kebutuhan Sewa Teratas
        </p>
        {purposeAnalytics.rows.length === 0 ? (
          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            Belum ada tag kebutuhan pada periode ini.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {purposeAnalytics.rows.slice(0, 5).map((row) => (
              <span
                key={row.code}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${CRM_STATUS_TONE_BADGE[row.colorTone]}`}
              >
                <span>{row.label}</span>
                <span className="tabular-nums opacity-75">
                  {row.orderCount}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function BreakdownTransactionsCard({
  items,
  dateRangeLabel,
  exportUrl,
}: {
  items: DashboardBreakdownOrderItem[];
  dateRangeLabel: string;
  exportUrl: string;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(
      (item) =>
        item.bookingCode.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.customerPhone.toLowerCase().includes(q) ||
        item.unitSummary.toLowerCase().includes(q) ||
        item.methodName.toLowerCase().includes(q)
    );
  }, [items, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );
  const filteredGrossTotal = useMemo(
    () => filtered.reduce((sum, item) => sum + item.totalAmount, 0),
    [filtered]
  );

  const firstItem = filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const lastItem = Math.min(safePage * pageSize, filtered.length);

  return (
    <div
      id="net-income-breakdown"
      className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-[#121214]"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-zinc-200/80 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5 dark:border-zinc-800/80">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Breakdown Transaksi Net Income
            </h3>
            <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
              {dateRangeLabel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            {filtered.length} transaksi terealisasi pada filter periode ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari pelanggan, booking..."
              className="h-8 w-full rounded-lg border border-zinc-200 bg-[#f5f5f7] pl-8 pr-3 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-[#007aff] sm:w-52 dark:border-zinc-800 dark:bg-black dark:text-zinc-100 dark:focus:border-[#0a84ff]"
            />
          </div>

          <a
            href={exportUrl}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#007aff] px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Download className="h-3 w-3" />
            <span>Export CSV</span>
          </a>

          <div className="hidden shrink-0 flex-col pl-1 text-right sm:flex">
            <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
              Total Gross
            </span>
            <span className="text-xs font-semibold tabular-nums text-emerald-500">
              {formatRupiah(filteredGrossTotal)}
            </span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-900/40 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Booking & Waktu Bayar</th>
              <th className="px-4 py-2.5 font-medium">Pelanggan</th>
              <th className="px-4 py-2.5 font-medium">Unit Sewa</th>
              <th className="px-4 py-2.5 text-center font-medium">Metode</th>
              <th className="px-4 py-2.5 text-center font-medium">Status</th>
              <th className="px-4 py-2.5 text-right font-medium">
                Grand Total
              </th>
              <th className="px-4 py-2.5 text-center font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-6 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  Tidak ada transaksi pada filter periode ini.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="font-mono text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                      #{row.bookingCode}
                    </div>
                    <div className="mt-0.5 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.paidAtLabel}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {row.customerName}
                    </div>
                    <div className="mt-0.5 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.customerPhone}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div
                      title={row.unitSummary}
                      className="max-w-[200px] truncate font-medium text-zinc-900 dark:text-zinc-100"
                    >
                      {row.unitSummary}
                    </div>
                    <div className="mt-0.5 text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.scheduleLabel}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {row.methodName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(row.statusCode)}`}
                    >
                      {row.statusLabel}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatRupiah(row.totalAmount)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Link
                      href={getOrderInvoiceHref(row.bookingCode)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <span>Detail</span>
                      <ChevronRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-zinc-200/80 bg-zinc-50/50 px-4 py-3 text-xs sm:flex-row sm:px-5 dark:border-zinc-800/80 dark:bg-zinc-900/30">
          <div className="text-zinc-500 dark:text-zinc-400">
            Menampilkan{" "}
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              {firstItem}
            </span>
            –
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              {lastItem}
            </span>{" "}
            dari{" "}
            <span className="font-medium text-zinc-900 dark:text-zinc-100">
              {filtered.length}
            </span>{" "}
            transaksi
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Halaman sebelumnya"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-black dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <div className="flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs tabular-nums dark:border-zinc-800 dark:bg-black">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {safePage}
                </span>
                <span className="text-zinc-400">/</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {totalPages}
                </span>
              </div>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Halaman berikutnya"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-800 dark:bg-black dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
