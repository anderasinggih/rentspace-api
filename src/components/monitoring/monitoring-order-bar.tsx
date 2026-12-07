"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Button } from "react-aria-components";
import type { OrderRowDto } from "@/components/orders/types";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  getCustomerProfileHref,
  getOrderInvoiceHref,
} from "@/lib/route-slugs";
import type { MonitoringCountdownResult } from "@/lib/monitoring-countdown";

interface MonitoringOrderBarProps {
  order: OrderRowDto;
  countdown: MonitoringCountdownResult;
  expanded: boolean;
  canProcess: boolean;
  onToggleExpand: () => void;
  onOpenProcess: () => void;
}

export function MonitoringOrderBar({
  order,
  countdown,
  expanded,
  canProcess,
  onToggleExpand,
  onOpenProcess,
}: MonitoringOrderBarProps) {
  const remainingAmount = Math.max(0, order.totalAmount - order.paidAmount);
  const unitSummary = order.items
    .map((item) =>
      item.unit.unitModel
        ? `${item.unit.unitCode} (${item.unit.unitModel.name})`
        : item.unit.unitCode
    )
    .join(", ");

  let containerClass =
    "overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]";
  let countdownPillClass =
    "shrink-0 rounded-lg border border-zinc-200 bg-zinc-100 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200";

  if (countdown.isOverdue) {
    containerClass =
      "overflow-hidden rounded-xl border border-red-500/45 bg-red-500/[0.08] dark:border-red-500/40 dark:bg-red-950/30";
    countdownPillClass =
      "shrink-0 animate-pulse rounded-lg border border-red-500/40 bg-red-500/20 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-red-600 dark:text-red-400";
  } else if (order.status.code === "rent") {
    containerClass =
      "overflow-hidden rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] dark:border-emerald-500/25 dark:bg-emerald-950/20";
    countdownPillClass =
      "shrink-0 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300";
  } else if (order.status.code === "paid") {
    containerClass =
      "overflow-hidden rounded-xl border border-blue-500/30 bg-blue-500/[0.06] dark:border-blue-500/25 dark:bg-blue-950/20";
    countdownPillClass =
      "shrink-0 rounded-lg border border-blue-500/30 bg-blue-500/15 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-blue-700 dark:text-blue-300";
  } else if (order.status.code === "pending") {
    containerClass =
      "overflow-hidden rounded-xl border border-amber-500/35 bg-amber-500/[0.07] dark:border-amber-500/25 dark:bg-amber-950/20";
    countdownPillClass =
      "shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-300";
  }

  return (
    <div className={containerClass}>
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="flex w-full cursor-pointer items-center justify-between gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-xs font-semibold sm:text-sm">
              {order.customer.fullNameKtp}
            </span>
            <span className="hidden shrink-0 text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline">
              · {order.status.label}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
              {order.items.map((item) => item.unit.unitCode).join(", ")}
            </span>
            <span> · {order.branch.name}</span>
            <span className="sm:hidden"> · {order.status.label}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span className={countdownPillClass}>{countdown.badgeText}</span>
          <ChevronDown
            className={
              expanded
                ? "h-4 w-4 shrink-0 rotate-180 text-zinc-400 transition-transform"
                : "h-4 w-4 shrink-0 text-zinc-400 transition-transform"
            }
          />
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-zinc-200/80 px-3.5 py-3 text-xs dark:border-zinc-800">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Order & Unit
              </p>
              <p className="font-mono text-xs font-semibold">
                {order.bookingCode}
              </p>
              <p className="text-zinc-700 dark:text-zinc-300">{unitSummary}</p>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Jadwal Sewa
              </p>
              <p className="tabular-nums text-zinc-800 dark:text-zinc-200">
                Ambil: {formatDateTimeId(order.startAt)}
              </p>
              <p
                className={
                  countdown.group === "return" && countdown.isOverdue
                    ? "font-medium tabular-nums text-red-600 dark:text-red-400"
                    : "tabular-nums text-zinc-800 dark:text-zinc-200"
                }
              >
                Kembali: {formatDateTimeId(order.endAt)}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Penyewa
              </p>
              <p className="font-medium">{order.customer.fullNameKtp}</p>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {order.customer.phone}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Pembayaran
              </p>
              <p className="tabular-nums">
                Total {formatRupiah(order.totalAmount)} · Dibayar{" "}
                {formatRupiah(order.paidAmount)}
              </p>
              <p
                className={
                  remainingAmount > 0
                    ? "font-medium tabular-nums text-amber-600 dark:text-amber-400"
                    : "tabular-nums text-emerald-600 dark:text-emerald-400"
                }
              >
                {remainingAmount > 0
                  ? `Sisa tagihan ${formatRupiah(remainingAmount)}`
                  : "Lunas"}
              </p>
            </div>
          </div>

          {order.notes && (
            <p className="rounded-lg bg-zinc-100/80 px-2.5 py-2 text-[11px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
              Catatan: {order.notes}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Link
              href={getCustomerProfileHref(order.customer.phone)}
              className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Profil
            </Link>
            <Link
              href={getOrderInvoiceHref(order.bookingCode)}
              className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Invoice
            </Link>
            {canProcess && (
              <Button
                type="button"
                onPress={onOpenProcess}
                className="cursor-pointer rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              >
                Buka Proses
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
