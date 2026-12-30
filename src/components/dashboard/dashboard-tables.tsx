"use client";

import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatRupiah } from "@/lib/format";
import { getCustomerProfileHref, getOrderInvoiceHref } from "@/lib/route-slugs";
import type {
  DashboardActiveRentalItem,
  DashboardBreakdownOrderItem,
  DashboardLedgerEntryItem,
  DashboardTopModelItem,
  DashboardTopTenantItem,
} from "@/services/dashboard.service";

const STATUS_TEXT_MAP: Record<string, string> = {
  completed: "text-emerald-600 dark:text-emerald-400",
  done: "text-emerald-600 dark:text-emerald-400",
  rent: "text-[#007aff] dark:text-[#0a84ff]",
  paid: "text-sky-600 dark:text-sky-400",
  pending: "text-amber-600 dark:text-amber-400",
  cancel: "text-red-600 dark:text-red-400",
};

function getStatusTextClass(code: string): string {
  return STATUS_TEXT_MAP[code] ?? "text-zinc-500 dark:text-zinc-400";
}

export function LedgerFeedList({
  items,
  showBranch,
}: {
  items: DashboardLedgerEntryItem[];
  showBranch: boolean;
}) {
  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
        Belum ada catatan keuangan pada periode ini.
      </p>
    );
  }

  return (
    <div className="divide-y divide-zinc-200/80 max-h-[260px] overflow-y-auto dark:divide-zinc-800/80">
      {items.map((entry) => {
        const isIncome = entry.direction === "income";
        return (
          <div
            key={entry.id}
            className="flex items-center justify-between gap-3 py-2.5 text-xs"
          >
            <div className="min-w-0 flex-1">
              {entry.bookingCode ? (
                <Link
                  href={getOrderInvoiceHref(entry.bookingCode)}
                  className="block truncate font-medium text-zinc-900 hover:text-[#007aff] dark:text-zinc-100 dark:hover:text-[#0a84ff]"
                >
                  {entry.description}
                </Link>
              ) : (
                <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                  {entry.description}
                </p>
              )}
              <p className="mt-0.5 truncate text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {entry.dateLabel}
                {showBranch ? ` · ${entry.branchName}` : ""}
              </p>
            </div>

            <span
              className={
                isIncome
                  ? "shrink-0 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                  : "shrink-0 font-semibold tabular-nums text-red-600 dark:text-red-400"
              }
            >
              {isIncome ? "+" : "-"}
              {formatRupiah(entry.amount)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function LiveActivityList({
  items,
}: {
  items: DashboardActiveRentalItem[];
}) {
  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
        Tidak ada unit yang sedang disewa saat ini.
      </p>
    );
  }

  return (
    <div className="divide-y divide-zinc-200/80 max-h-[260px] overflow-y-auto dark:divide-zinc-800/80">
      {items.map((rental) => (
        <Link
          key={rental.id}
          href={getOrderInvoiceHref(rental.bookingCode)}
          className="flex items-center justify-between gap-3 py-2.5 text-xs transition-opacity hover:opacity-80"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
              {rental.customerName}
            </p>
            <p className="mt-0.5 truncate text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {rental.unitLabels.join(", ")} · s/d {rental.endAtLabel}
            </p>
          </div>
          <span
            className={
              rental.isOverdue
                ? "shrink-0 text-xs font-semibold text-red-600 dark:text-red-400"
                : "shrink-0 text-xs font-semibold text-emerald-600 dark:text-emerald-400"
            }
          >
            {rental.isOverdue ? "Telat" : "Disewa"}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function TopUnitsTable({ items }: { items: DashboardTopModelItem[] }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Unit Terlaris
        </h3>
        <Link
          href="/units"
          className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
        >
          Kelola
        </Link>
      </div>
      <div className="overflow-x-auto border-t border-zinc-200/80 dark:border-zinc-800/80">
        <table className="w-full text-left text-xs">
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {items.length === 0 ? (
              <tr>
                <td className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                  Belum ada data.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.modelId}>
                  <td className="py-2.5 pr-3 font-medium text-zinc-900 dark:text-zinc-100">
                    {item.modelName}
                  </td>
                  <td className="px-3 py-2.5 text-center tabular-nums text-zinc-500 dark:text-zinc-400">
                    {item.paidOrders}x
                  </td>
                  <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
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

export function TopTenantsTable({ items }: { items: DashboardTopTenantItem[] }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Penyewa Teratas
        </h3>
        <Link
          href="/customers"
          className="text-xs font-medium text-[#007aff] dark:text-[#0a84ff]"
        >
          Semua
        </Link>
      </div>
      <div className="overflow-x-auto border-t border-zinc-200/80 dark:border-zinc-800/80">
        <table className="w-full text-left text-xs">
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {items.length === 0 ? (
              <tr>
                <td className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                  Belum ada data.
                </td>
              </tr>
            ) : (
              items.map((tenant) => (
                <tr key={tenant.customerId}>
                  <td className="py-2.5 pr-3">
                    <Link
                      href={getCustomerProfileHref(tenant.phone)}
                      className="font-medium text-zinc-900 hover:text-[#007aff] dark:text-zinc-100 dark:hover:text-[#0a84ff]"
                    >
                      {tenant.name}
                    </Link>
                    <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {tenant.phone}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-center tabular-nums text-zinc-500 dark:text-zinc-400">
                    {tenant.orderCount}x
                  </td>
                  <td className="py-2.5 pl-3 text-right font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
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

export function BreakdownTransactionsCard({
  items,
  exportUrl,
}: {
  items: DashboardBreakdownOrderItem[];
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

  return (
    <div id="net-income-breakdown" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari penyewa atau kode..."
            className="h-9 w-full rounded-xl bg-zinc-200/70 pl-8 pr-3 text-xs text-zinc-900 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-[#007aff] dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:ring-[#0a84ff]"
          />
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            Total {formatRupiah(filteredGrossTotal)}
          </span>
          <a
            href={exportUrl}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      <div className="overflow-x-auto border-t border-zinc-200/80 dark:border-zinc-800/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200/80 text-[11px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
            <tr>
              <th className="py-2.5 pr-3 font-medium">Kode & Waktu</th>
              <th className="px-3 py-2.5 font-medium">Penyewa</th>
              <th className="px-3 py-2.5 font-medium">Unit</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="px-3 py-2.5 text-right font-medium">Nominal</th>
              <th className="py-2.5 pl-3 text-right font-medium">Invoice</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  Tidak ada transaksi pada periode ini.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap py-3 pr-3">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {row.bookingCode}
                    </p>
                    <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.paidAtLabel}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-zinc-900 dark:text-zinc-100">
                      {row.customerName}
                    </p>
                    <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {row.customerPhone}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="max-w-[200px] truncate text-zinc-800 dark:text-zinc-200">
                      {row.unitSummary}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {row.methodName}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`font-semibold ${getStatusTextClass(row.statusCode)}`}
                    >
                      {row.statusLabel}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatRupiah(row.totalAmount)}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <Link
                      href={getOrderInvoiceHref(row.bookingCode)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg bg-zinc-200/80 px-2.5 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    >
                      <span>Buka</span>
                      <ChevronRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs">
          <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
            Halaman {safePage} / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Halaman sebelumnya"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-zinc-200/80 text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Halaman berikutnya"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-zinc-200/80 text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-100"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
