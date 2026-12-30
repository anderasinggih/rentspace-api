"use client";

import { ChevronDown, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Button } from "react-aria-components";
import type { OrderRowDto } from "@/components/orders/types";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { MonitoringCountdownResult } from "@/lib/monitoring-countdown";
import {
  getChatThreadHref,
  getCustomerProfileHref,
  getOrderInvoiceHref,
} from "@/lib/route-slugs";

interface MonitoringOrderBarProps {
  order: OrderRowDto;
  countdown: MonitoringCountdownResult;
  expanded: boolean;
  canProcess: boolean;
  onToggleExpand: () => void;
  onOpenProcess: (tab?: "payment" | "handover" | "return") => void;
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
        ? `${item.unit.unitModel.name} (${item.unit.unitCode})`
        : item.unit.unitCode
    )
    .join(", ");

  const statusTone = countdown.isOverdue
    ? "text-red-600 dark:text-red-400"
    : order.status.code === "rent"
      ? "text-emerald-600 dark:text-emerald-400"
      : order.status.code === "paid"
        ? "text-[#007aff] dark:text-[#0a84ff]"
        : "text-amber-600 dark:text-amber-400";

  const dotTone = countdown.isOverdue
    ? "bg-red-500"
    : order.status.code === "rent"
      ? "bg-emerald-500"
      : order.status.code === "paid"
        ? "bg-[#007aff] dark:bg-[#0a84ff]"
        : "bg-amber-500";

  const quickAction: {
    label: string;
    tab: "payment" | "handover" | "return";
    toneClass: string;
  } | null =
    order.status.code === "pending"
      ? {
          label: "Terima Bayar",
          tab: "payment",
          toneClass: "bg-amber-500 text-zinc-950 hover:opacity-90",
        }
      : order.status.code === "paid"
        ? {
            label: "Serah Terima",
            tab: "handover",
            toneClass:
              "bg-[#007aff] text-white hover:opacity-90 dark:bg-[#0a84ff]",
          }
        : order.status.code === "rent"
          ? {
              label: "Terima Kembali",
              tab: "return",
              toneClass: countdown.isOverdue
                ? "bg-red-600 text-white hover:opacity-90"
                : "bg-emerald-600 text-white hover:opacity-90",
            }
          : null;

  const branchTag = order.branch.code || order.branch.name;

  return (
    <div className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left transition-opacity hover:opacity-85"
        >
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotTone}`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {order.customer.fullNameKtp}
              </p>
              <span
                className={`shrink-0 text-xs font-semibold tabular-nums ${statusTone}`}
              >
                {countdown.badgeText}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
              {branchTag} · {unitSummary}
            </p>
          </div>
          <ChevronDown
            className={
              expanded
                ? "h-4 w-4 shrink-0 rotate-180 text-zinc-400 transition-transform"
                : "h-4 w-4 shrink-0 text-zinc-400 transition-transform"
            }
          />
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {canProcess && quickAction && (
            <Button
              type="button"
              onPress={() => onOpenProcess(quickAction.tab)}
              className={`h-8 cursor-pointer rounded-xl px-3 text-xs font-semibold transition-opacity ${quickAction.toneClass}`}
            >
              {quickAction.label}
            </Button>
          )}
          <Link
            href={getChatThreadHref({ phone: order.customer.phone, waJid: "" })}
            aria-label={`Chat WA ${order.customer.fullNameKtp}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-200/85 text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <MessageCircle className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-3 pl-5 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Kode Booking
              </p>
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                {order.bookingCode}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Jadwal
              </p>
              <p className="tabular-nums text-zinc-800 dark:text-zinc-200">
                {formatDateTimeId(order.startAt)} –{" "}
                {formatDateTimeId(order.endAt)}
              </p>
            </div>

            <div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Pembayaran
              </p>
              <p
                className={
                  remainingAmount > 0
                    ? "font-semibold tabular-nums text-amber-600 dark:text-amber-400"
                    : "font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                }
              >
                {remainingAmount > 0
                  ? `Sisa ${formatRupiah(remainingAmount)}`
                  : `Lunas · ${formatRupiah(order.totalAmount)}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {canProcess && (
              <Button
                type="button"
                onPress={() => onOpenProcess()}
                className="h-8 cursor-pointer rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
              >
                Semua Aksi
              </Button>
            )}
            <Link
              href={getOrderInvoiceHref(order.bookingCode)}
              className="inline-flex h-8 items-center rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Invoice
            </Link>
            <Link
              href={getCustomerProfileHref(order.customer.phone)}
              className="inline-flex h-8 items-center rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Profil
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
