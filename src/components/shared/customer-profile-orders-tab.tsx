"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import type { CustomerFullProfileView } from "@/services/customer-profile.service";

interface CustomerProfileOrdersTabProps {
  orders: CustomerFullProfileView["orders"];
}

export function CustomerProfileOrdersTab({
  orders,
}: CustomerProfileOrdersTabProps) {
  return (
    <>
      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 md:hidden">
        {orders.map((ord) => (
          <div key={ord.id} className="space-y-2 px-4 py-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono font-semibold">
                  {ord.bookingCode}
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {ord.statusLabel}
                </span>
              </div>
              <Link
                href={getOrderInvoiceHref(ord.bookingCode)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <FileText className="h-3 w-3" />
                <span>Invoice</span>
              </Link>
            </div>

            <p className="font-medium text-zinc-800 dark:text-zinc-200">
              {ord.unitSummary} · {ord.branchName}
            </p>
            {ord.rentalPurposeLabel && (
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                Tujuan: {ord.rentalPurposeLabel}
                {ord.rentalPurposeDetail ? ` (${ord.rentalPurposeDetail})` : ""}
              </p>
            )}
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {formatDateTimeId(ord.startAt)} — {formatDateTimeId(ord.endAt)}
            </p>
            <div className="flex items-center justify-between pt-0.5 tabular-nums">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Total {formatRupiah(ord.totalAmount)} · Masuk{" "}
                {formatRupiah(ord.paidAmount)}
              </span>
              {ord.remainingAmount > 0 ? (
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  Sisa {formatRupiah(ord.remainingAmount)}
                </span>
              ) : (
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Lunas
                </span>
              )}
            </div>
          </div>
        ))}
        {orders.length === 0 && (
          <p className="px-4 py-10 text-center text-xs text-zinc-500">
            Belum ada riwayat transaksi yang cocok.
          </p>
        )}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 bg-[#f5f5f7] text-[11px] font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-black/60 dark:text-zinc-400">
              <th className="px-4 py-3">Kode Booking</th>
              <th className="px-4 py-3">Unit & Cabang</th>
              <th className="px-4 py-3">Jadwal Sewa</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Total & Bayar</th>
              <th className="px-4 py-3 text-right">Sisa</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {orders.map((ord) => (
              <tr
                key={ord.id}
                className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
              >
                <td className="px-4 py-3 align-top">
                  <p className="font-mono font-semibold">{ord.bookingCode}</p>
                  <p className="mt-0.5 text-[10px] text-zinc-500">
                    {ord.source === "whatsapp" ? "WhatsApp AI" : "Admin Web"}
                  </p>
                </td>
                <td className="px-4 py-3 align-top">
                  <p className="font-medium">{ord.unitSummary}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {ord.branchName}
                  </p>
                  {ord.rentalPurposeLabel && (
                    <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                      {ord.rentalPurposeLabel}
                      {ord.rentalPurposeDetail
                        ? ` · ${ord.rentalPurposeDetail}`
                        : ""}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 align-top text-[11px] text-zinc-600 dark:text-zinc-300">
                  <p>{formatDateTimeId(ord.startAt)}</p>
                  <p className="text-zinc-500">
                    s/d {formatDateTimeId(ord.endAt)}
                  </p>
                </td>
                <td className="px-4 py-3 align-top text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  {ord.statusLabel}
                </td>
                <td className="px-4 py-3 text-right align-top tabular-nums">
                  <p className="font-semibold">
                    {formatRupiah(ord.totalAmount)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    Bayar {formatRupiah(ord.paidAmount)}
                  </p>
                </td>
                <td className="px-4 py-3 text-right align-top tabular-nums">
                  {ord.remainingAmount > 0 ? (
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {formatRupiah(ord.remainingAmount)}
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Lunas
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right align-top">
                  <Link
                    href={getOrderInvoiceHref(ord.bookingCode)}
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Invoice</span>
                  </Link>
                </td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-xs text-zinc-500"
                >
                  Belum ada riwayat transaksi yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
