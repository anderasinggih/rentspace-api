"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "react-aria-components";
import { OrderProcessPanel } from "@/components/orders/order-process-panel";
import {
  ORDER_STATUS_TONE,
  type OrderRowDto,
  type PaymentMethodDto,
} from "@/components/orders/types";
import { formatDateTimeId } from "@/lib/format";

interface UnitTimelineRow {
  id: number;
  branchId: number;
  unitCode: string;
  color: string;
  operationalStatus: string;
  branch: { id: number; name: string };
  unitModel: { id: number; name: string; storageSpec: string };
}

interface MaintenanceTimelineRow {
  id: number;
  unitId: number;
  title: string;
  startAt: string | Date;
  endAt: string | Date;
}

export interface MonitoringWorkspaceData {
  selectedBranchId: number | null;
  monthKey: string;
  anchorDate: string;
  branches: Array<{ id: number; name: string }>;
  units: UnitTimelineRow[];
  paymentMethods: PaymentMethodDto[];
  orders: OrderRowDto[];
  maintenances: MaintenanceTimelineRow[];
}

interface MonitoringWorkspaceProps {
  initialData: MonitoringWorkspaceData;
}

const COL_START_CLASS: Record<number, string> = {
  1: "col-start-1",
  2: "col-start-2",
  3: "col-start-3",
  4: "col-start-4",
  5: "col-start-5",
  6: "col-start-6",
  7: "col-start-7",
};

const COL_SPAN_CLASS: Record<number, string> = {
  1: "col-span-1",
  2: "col-span-2",
  3: "col-span-3",
  4: "col-span-4",
  5: "col-span-5",
  6: "col-span-6",
  7: "col-span-7",
};

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function buildMonthGrid(monthKey: string): {
  label: string;
  cells: Array<{ dateKey: string; dayNumber: number; inMonth: boolean }>;
} {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(year, monthIdx, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIdx, 1 - startWeekday);

  const cells: Array<{ dateKey: string; dayNumber: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push({
      dateKey: toDateKey(d),
      dayNumber: d.getDate(),
      inMonth: d.getMonth() === monthIdx,
    });
  }

  const label = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(firstDay);

  return { label, cells };
}

function buildSevenDays(anchorDate: string): Array<{
  dateKey: string;
  shortLabel: string;
  startMs: number;
  endMs: number;
}> {
  const base = new Date(`${anchorDate}T00:00:00`);
  const days: Array<{
    dateKey: string;
    shortLabel: string;
    startMs: number;
    endMs: number;
  }> = [];

  for (let i = 0; i < 7; i += 1) {
    const start = new Date(base);
    start.setDate(base.getDate() + i);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setHours(23, 59, 59, 999);
    days.push({
      dateKey: toDateKey(start),
      shortLabel: new Intl.DateTimeFormat("id-ID", {
        weekday: "short",
        day: "2-digit",
        month: "short",
      }).format(start),
      startMs: start.getTime(),
      endMs: end.getTime(),
    });
  }
  return days;
}

export function MonitoringWorkspace({ initialData }: MonitoringWorkspaceProps) {
  const [data, setData] = useState<MonitoringWorkspaceData>(initialData);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(
    initialData.orders[0]?.id ?? null
  );
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  async function loadMonitoring(next: {
    branchId?: number | null;
    monthKey?: string;
    anchorDate?: string;
  }) {
    setLoading(true);
    try {
      const branchId =
        next.branchId !== undefined ? next.branchId : data.selectedBranchId;
      const monthKey = next.monthKey ?? data.monthKey;
      const anchorDate = next.anchorDate ?? data.anchorDate;

      const params = new URLSearchParams();
      params.set("branchId", branchId ? String(branchId) : "all");
      params.set("month", monthKey);
      params.set("date", anchorDate);

      const response = await fetch(`/api/monitoring?${params.toString()}`);
      if (!response.ok) {
        return;
      }
      const fresh = (await response.json()) as MonitoringWorkspaceData;
      setData(fresh);
    } finally {
      setLoading(false);
    }
  }

  function shiftMonth(delta: number) {
    const [y, m] = data.monthKey.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const nextMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    void loadMonitoring({ monthKey: nextMonth });
  }

  function shiftWeek(deltaDays: number) {
    const d = new Date(`${data.anchorDate}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    const nextDate = toDateKey(d);
    const nextMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    void loadMonitoring({ anchorDate: nextDate, monthKey: nextMonth });
  }

  const monthGrid = buildMonthGrid(data.monthKey);
  const timelineDays = buildSevenDays(data.anchorDate);
  const activeOrders = data.orders.filter((o) => o.status.blocksSchedule);
  const selectedOrder =
    data.orders.find((o) => o.id === selectedOrderId) ?? null;

  function countOrdersOnDate(dateKey: string): number {
    const dayStart = new Date(`${dateKey}T00:00:00`).getTime();
    const dayEnd = new Date(`${dateKey}T23:59:59`).getTime();
    return activeOrders.filter((order) => {
      const s = new Date(order.startAt).getTime();
      const e = new Date(order.endAt).getTime();
      return s <= dayEnd && e >= dayStart;
    }).length;
  }

  function computeSpan(startVal: string | Date, endVal: string | Date) {
    const s = new Date(startVal).getTime();
    const e = new Date(endVal).getTime();
    let firstCol = -1;
    let lastCol = -1;
    timelineDays.forEach((day, idx) => {
      if (s <= day.endMs && e >= day.startMs) {
        if (firstCol === -1) {
          firstCol = idx + 1;
        }
        lastCol = idx + 1;
      }
    });
    if (firstCol === -1) {
      return null;
    }
    return {
      colStart: firstCol,
      colSpan: lastCol - firstCol + 1,
    };
  }

  return (
    <div className="space-y-5">
      {message && (
        <p
          className={
            message.type === "error"
              ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              : "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter cabang monitoring"
            value={data.selectedBranchId ? String(data.selectedBranchId) : "all"}
            onChange={(event) =>
              void loadMonitoring({
                branchId:
                  event.target.value === "all"
                    ? null
                    : Number(event.target.value),
              })
            }
            className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs font-medium dark:border-zinc-700 dark:bg-black"
          >
            <option value="all">Semua Cabang</option>
            {data.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-2 py-1 dark:border-zinc-700">
            <Button
              type="button"
              onPress={() => shiftWeek(-7)}
              aria-label="Minggu sebelumnya"
              className="cursor-pointer rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-xs font-medium tabular-nums">
              {timelineDays[0]?.shortLabel} — {timelineDays[6]?.shortLabel}
            </span>
            <Button
              type="button"
              onPress={() => shiftWeek(7)}
              aria-label="Minggu berikutnya"
              className="cursor-pointer rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {loading && (
            <span className="text-xs text-zinc-500">Memuat jadwal...</span>
          )}
        </div>

        <Link
          href="/orders"
          className="rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
        >
          Kelola / Buat Order
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold capitalize">
                Kalender Okupansi · {monthGrid.label}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  onPress={() => shiftMonth(-1)}
                  className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 dark:border-zinc-700"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  onPress={() => shiftMonth(1)}
                  className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 dark:border-zinc-700"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <span>Sen</span>
              <span>Sel</span>
              <span>Rab</span>
              <span>Kam</span>
              <span>Jum</span>
              <span>Sab</span>
              <span>Min</span>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthGrid.cells.map((cell) => {
                const count = countOrdersOnDate(cell.dateKey);
                const isAnchor = cell.dateKey === data.anchorDate;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() =>
                      void loadMonitoring({ anchorDate: cell.dateKey })
                    }
                    className={
                      isAnchor
                        ? "flex min-h-12 cursor-pointer flex-col items-start justify-between rounded-xl border border-[#007aff] bg-[#007aff]/10 p-1.5 text-left dark:border-[#0a84ff]"
                        : cell.inMonth
                          ? "flex min-h-12 cursor-pointer flex-col items-start justify-between rounded-xl border border-zinc-200 p-1.5 text-left hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800/70"
                          : "flex min-h-12 cursor-pointer flex-col items-start justify-between rounded-xl border border-transparent p-1.5 text-left opacity-40"
                    }
                  >
                    <span className="text-[11px] font-medium tabular-nums">
                      {cell.dayNumber}
                    </span>
                    {count > 0 && (
                      <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white dark:bg-zinc-100 dark:text-zinc-950">
                        {count} sewa
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 overflow-x-auto dark:border-zinc-800 dark:bg-[#1c1c1e]">
            <h2 className="text-sm font-semibold">
              Timeline Armada (7 Hari Mulai {data.anchorDate})
            </h2>

            <div className="min-w-[640px] space-y-2">
              <div className="grid grid-cols-12 gap-2 border-b border-zinc-200 pb-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <div className="col-span-3">Unit</div>
                <div className="col-span-9 grid grid-cols-7 gap-1 text-center">
                  {timelineDays.map((day) => (
                    <span key={day.dateKey}>{day.shortLabel}</span>
                  ))}
                </div>
              </div>

              {data.units.map((unit) => {
                const unitOrders = activeOrders.filter((order) =>
                  order.items.some((item) => item.unitId === unit.id)
                );
                const unitMaint = data.maintenances.filter(
                  (m) => m.unitId === unit.id
                );

                return (
                  <div
                    key={unit.id}
                    className="grid grid-cols-12 items-center gap-2 border-b border-zinc-200/70 py-2 dark:border-zinc-800/70"
                  >
                    <div className="col-span-3 pr-2">
                      <p className="font-mono text-xs font-semibold">
                        {unit.unitCode}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {unit.unitModel.name} · {unit.branch.name}
                      </p>
                    </div>

                    <div className="col-span-9 grid grid-cols-7 gap-1">
                      {unitOrders.map((order) => {
                        const span = computeSpan(order.startAt, order.endAt);
                        if (!span) {
                          return null;
                        }
                        const startCls = COL_START_CLASS[span.colStart];
                        const spanCls = COL_SPAN_CLASS[span.colSpan];
                        const tone =
                          ORDER_STATUS_TONE[order.status.code] ??
                          "border-zinc-500/30 bg-zinc-500/10";
                        return (
                          <button
                            key={order.id}
                            type="button"
                            onClick={() => setSelectedOrderId(order.id)}
                            className={`${startCls} ${spanCls} cursor-pointer truncate rounded-lg border px-2 py-1 text-left text-[11px] font-medium transition-opacity hover:opacity-85 ${tone}`}
                          >
                            {order.bookingCode} · {order.customer.fullNameKtp}
                          </button>
                        );
                      })}
                      {unitMaint.map((maint) => {
                        const span = computeSpan(maint.startAt, maint.endAt);
                        if (!span) {
                          return null;
                        }
                        const startCls = COL_START_CLASS[span.colStart];
                        const spanCls = COL_SPAN_CLASS[span.colSpan];
                        return (
                          <div
                            key={`m-${maint.id}`}
                            className={`${startCls} ${spanCls} truncate rounded-lg border border-zinc-400/40 bg-zinc-400/15 px-2 py-1 text-[11px] text-zinc-600 dark:text-zinc-300`}
                          >
                            Maintenance: {maint.title}
                          </div>
                        );
                      })}
                      {unitOrders.length === 0 && unitMaint.length === 0 && (
                        <div className="col-span-7 py-1 text-[11px] text-zinc-400 dark:text-zinc-600">
                          Tersedia sepanjang rentang
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          {selectedOrder ? (
            <OrderProcessPanel
              order={selectedOrder}
              paymentMethods={data.paymentMethods}
              onRefresh={() => loadMonitoring({})}
              onNotify={(type, text) => setMessage({ type, text })}
              onClose={() => setSelectedOrderId(null)}
            />
          ) : (
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]">
              <h2 className="text-sm font-semibold">
                Antrian Proses Operasional ({data.orders.length})
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Pilih transaksi pada timeline atau daftar di bawah untuk memvalidasi pembayaran, serah terima, atau pengembalian.
              </p>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {data.orders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className="flex w-full cursor-pointer items-center justify-between py-2.5 text-left text-xs hover:opacity-80"
                  >
                    <div>
                      <p className="font-mono font-semibold">
                        {order.bookingCode}
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400">
                        {order.customer.fullNameKtp} ·{" "}
                        {formatDateTimeId(order.startAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${ORDER_STATUS_TONE[order.status.code] ?? "border-zinc-500/30"}`}
                    >
                      {order.status.label}
                    </span>
                  </button>
                ))}
                {data.orders.length === 0 && (
                  <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Belum ada transaksi pada periode ini.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
