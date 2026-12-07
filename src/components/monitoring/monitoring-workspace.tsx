"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "react-aria-components";
import { OrderProcessPanel } from "@/components/orders/order-process-panel";
import {
  ORDER_STATUS_TONE,
  type OrderRowDto,
  type PaymentMethodDto,
} from "@/components/orders/types";
import { FormSheet } from "@/components/ui/form-sheet";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { formatDateTimeId } from "@/lib/format";
import { groupAndSortMonitoringOrders } from "@/lib/monitoring-countdown";
import { MonitoringOrderBar } from "./monitoring-order-bar";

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
  generatedAt: string;
  selectedBranchId: number | null;
  monthKey: string;
  anchorDate: string;
  branches: Array<{ id: number; name: string }>;
  units: UnitTimelineRow[];
  paymentMethods: PaymentMethodDto[];
  runningOrders: OrderRowDto[];
  orders: OrderRowDto[];
  maintenances: MaintenanceTimelineRow[];
}

interface MonitoringWorkspaceProps {
  initialData: MonitoringWorkspaceData;
  canProcess?: boolean;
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

  const cells: Array<{ dateKey: string; dayNumber: number; inMonth: boolean }> =
    [];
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

export function MonitoringWorkspace({
  initialData,
  canProcess = true,
}: MonitoringWorkspaceProps) {
  const [data, setData] = useState<MonitoringWorkspaceData>(initialData);
  const [viewMode, setViewMode] = useState<"live" | "calendar">("live");
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() =>
    Date.parse(initialData.generatedAt)
  );
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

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
      setNowMs(Date.parse(fresh.generatedAt));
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

  const grouped = groupAndSortMonitoringOrders(data.runningOrders, nowMs);
  const totalRunning = grouped.returns.length + grouped.pickups.length;
  const monthGrid = buildMonthGrid(data.monthKey);
  const timelineDays = buildSevenDays(data.anchorDate);
  const activeCalendarOrders = data.orders.filter(
    (order) => order.status.blocksSchedule
  );
  const selectedOrder =
    data.runningOrders.find((order) => order.id === selectedOrderId) ?? null;

  function countOrdersOnDate(dateKey: string): number {
    const dayStart = new Date(`${dateKey}T00:00:00`).getTime();
    const dayEnd = new Date(`${dateKey}T23:59:59`).getTime();
    return activeCalendarOrders.filter((order) => {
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
    <div className="space-y-4">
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

      <div className="flex flex-col gap-2.5 rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#f5f5f7] p-1 dark:bg-black">
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={
                viewMode === "live"
                  ? "cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                  : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              Pantauan ({totalRunning})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={
                viewMode === "calendar"
                  ? "cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                  : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              Kalender & Jadwal
            </button>
          </div>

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
            className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-2.5 py-1.5 text-xs font-medium dark:border-zinc-700 dark:bg-black"
          >
            <option value="all">Semua Cabang</option>
            {data.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>

          {loading && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <IosSpinner size="sm" label="Memuat jadwal" />
            </span>
          )}
        </div>

        <Link
          href="/orders"
          className="rounded-xl bg-[#007aff] px-3.5 py-2 text-center text-xs font-medium text-white dark:bg-[#0a84ff] sm:py-1.5"
        >
          Order Baru
        </Link>
      </div>

      {viewMode === "live" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e]">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Pengembalian
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {grouped.returns.length}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e]">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Pengambilan
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {grouped.pickups.length}
              </p>
            </div>
            <div
              className={
                grouped.overdueCount > 0
                  ? "rounded-2xl border border-red-500/40 bg-red-500/[0.06] px-3.5 py-3 dark:border-red-500/35 dark:bg-red-950/25"
                  : "rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e]"
              }
            >
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Overdue
              </p>
              <p
                className={
                  grouped.overdueCount > 0
                    ? "mt-0.5 text-lg font-semibold tabular-nums text-red-600 dark:text-red-400"
                    : "mt-0.5 text-lg font-semibold tabular-nums"
                }
              >
                {grouped.overdueCount}
              </p>
            </div>
          </div>

          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Pengembalian · Sedang Disewa ({grouped.returns.length})
              </h2>
            </div>

            {grouped.returns.length === 0 ? (
              <p className="rounded-2xl border border-zinc-200 bg-white px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-400">
                Tidak ada unit yang sedang disewa saat ini.
              </p>
            ) : (
              <div className="space-y-2">
                {grouped.returns.map(({ order, countdown }) => (
                  <MonitoringOrderBar
                    key={order.id}
                    order={order}
                    countdown={countdown}
                    expanded={expandedOrderId === order.id}
                    canProcess={canProcess}
                    onToggleExpand={() =>
                      setExpandedOrderId((prev) =>
                        prev === order.id ? null : order.id
                      )
                    }
                    onOpenProcess={() => setSelectedOrderId(order.id)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Pengambilan · Menunggu Serah Terima ({grouped.pickups.length})
              </h2>
            </div>

            {grouped.pickups.length === 0 ? (
              <p className="rounded-2xl border border-zinc-200 bg-white px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-400">
                Tidak ada jadwal pengambilan unit yang aktif.
              </p>
            ) : (
              <div className="space-y-2">
                {grouped.pickups.map(({ order, countdown }) => (
                  <MonitoringOrderBar
                    key={order.id}
                    order={order}
                    countdown={countdown}
                    expanded={expandedOrderId === order.id}
                    canProcess={canProcess}
                    onToggleExpand={() =>
                      setExpandedOrderId((prev) =>
                        prev === order.id ? null : order.id
                      )
                    }
                    onOpenProcess={() => setSelectedOrderId(order.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-xs font-semibold capitalize sm:text-sm">
                Kalender · {monthGrid.label}
              </h2>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  onPress={() => shiftMonth(-1)}
                  aria-label="Bulan sebelumnya"
                  className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 dark:border-zinc-700"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  onPress={() => shiftMonth(1)}
                  aria-label="Bulan berikutnya"
                  className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 dark:border-zinc-700"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-zinc-500 dark:text-zinc-400 sm:gap-1.5 sm:text-[11px]">
              <span>Sen</span>
              <span>Sel</span>
              <span>Rab</span>
              <span>Kam</span>
              <span>Jum</span>
              <span>Sab</span>
              <span>Min</span>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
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
                        ? "flex min-h-11 min-w-0 cursor-pointer flex-col items-start justify-between overflow-hidden rounded-lg border border-[#007aff] bg-[#007aff]/10 p-1.5 text-left dark:border-[#0a84ff] sm:min-h-14 sm:rounded-xl sm:p-2"
                        : cell.inMonth
                          ? "flex min-h-11 min-w-0 cursor-pointer flex-col items-start justify-between overflow-hidden rounded-lg border border-zinc-200 p-1.5 text-left hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800/70 sm:min-h-14 sm:rounded-xl sm:p-2"
                          : "flex min-h-11 min-w-0 cursor-pointer flex-col items-start justify-between overflow-hidden rounded-lg border border-transparent p-1.5 text-left opacity-40 sm:min-h-14 sm:rounded-xl sm:p-2"
                    }
                  >
                    <span className="text-[11px] font-medium tabular-nums sm:text-xs">
                      {cell.dayNumber}
                    </span>
                    {count > 0 && (
                      <span className="max-w-full truncate rounded bg-zinc-900 px-1 py-0.5 text-[9px] font-medium leading-none tabular-nums text-white dark:bg-zinc-100 dark:text-zinc-950 sm:px-1.5 sm:text-[10px]">
                        {count}
                        <span className="hidden sm:inline"> sewa</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:space-y-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold sm:text-sm">
                Jadwal Armada (7 Hari)
              </h2>
              <div className="inline-flex items-center gap-0.5 rounded-xl border border-zinc-300 px-1.5 py-1 dark:border-zinc-700">
                <Button
                  type="button"
                  onPress={() => shiftWeek(-7)}
                  aria-label="Minggu sebelumnya"
                  className="shrink-0 cursor-pointer rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="truncate px-1.5 text-[11px] font-medium tabular-nums sm:text-xs">
                  {timelineDays[0]?.shortLabel} — {timelineDays[6]?.shortLabel}
                </span>
                <Button
                  type="button"
                  onPress={() => shiftWeek(7)}
                  aria-label="Minggu berikutnya"
                  className="shrink-0 cursor-pointer rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 md:hidden">
              {data.units.map((unit) => {
                const unitOrders = activeCalendarOrders.filter(
                  (order) =>
                    order.items.some((item) => item.unitId === unit.id) &&
                    computeSpan(order.startAt, order.endAt) !== null
                );
                const unitMaint = data.maintenances.filter(
                  (m) =>
                    m.unitId === unit.id &&
                    computeSpan(m.startAt, m.endAt) !== null
                );

                return (
                  <div key={unit.id} className="space-y-2 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono font-semibold">
                          {unit.unitCode}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                          {unit.unitModel.name} · {unit.branch.name}
                        </p>
                      </div>
                      {unitOrders.length === 0 && unitMaint.length === 0 && (
                        <span className="shrink-0 text-[11px] text-emerald-600 dark:text-emerald-400">
                          Tersedia
                        </span>
                      )}
                    </div>

                    {unitOrders.map((order) => {
                      const tone =
                        ORDER_STATUS_TONE[order.status.code] ??
                        "border-zinc-500/30 bg-zinc-500/10";
                      return (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => {
                            if (canProcess) {
                              setSelectedOrderId(order.id);
                            }
                          }}
                          className={`w-full cursor-pointer rounded-xl border px-3 py-2 text-left transition-opacity hover:opacity-85 ${tone}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold">
                              {order.customer.fullNameKtp}
                            </span>
                            <span className="shrink-0 font-mono text-[10px]">
                              {order.bookingCode}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] opacity-80">
                            {formatDateTimeId(order.startAt)} —{" "}
                            {formatDateTimeId(order.endAt)}
                          </p>
                        </button>
                      );
                    })}

                    {unitMaint.map((maint) => (
                      <div
                        key={`mm-${maint.id}`}
                        className="rounded-xl border border-zinc-400/40 bg-zinc-400/15 px-3 py-2 text-[11px] text-zinc-600 dark:text-zinc-300"
                      >
                        Perawatan: {maint.title}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto pb-1 md:block">
              <div className="min-w-[680px] space-y-2">
                <div className="grid grid-cols-12 gap-2 border-b border-zinc-200 pb-2 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <div className="col-span-3">Unit</div>
                  <div className="col-span-9 grid grid-cols-7 gap-1 text-center">
                    {timelineDays.map((day) => (
                      <span key={day.dateKey}>{day.shortLabel}</span>
                    ))}
                  </div>
                </div>

                {data.units.map((unit) => {
                  const unitOrders = activeCalendarOrders.filter((order) =>
                    order.items.some((item) => item.unitId === unit.id)
                  );
                  const unitMaint = data.maintenances.filter(
                    (m) => m.unitId === unit.id
                  );

                  return (
                    <div
                      key={unit.id}
                      className="grid grid-cols-12 items-center gap-2 border-b border-zinc-200/70 py-2.5 dark:border-zinc-800/70"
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
                              onClick={() => {
                                if (canProcess) {
                                  setSelectedOrderId(order.id);
                                }
                              }}
                              className={`${startCls} ${spanCls} cursor-pointer truncate rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-opacity hover:opacity-85 ${tone}`}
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
                              className={`${startCls} ${spanCls} truncate rounded-lg border border-zinc-400/40 bg-zinc-400/15 px-2 py-1.5 text-[11px] text-zinc-600 dark:text-zinc-300`}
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
            </div>
          </section>
        </div>
      )}

      <FormSheet
        isOpen={selectedOrder !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedOrderId(null);
          }
        }}
        title={
          selectedOrder
            ? `Proses Operasional · ${selectedOrder.bookingCode}`
            : "Proses Operasional"
        }
        subtitle="Validasi pembayaran, serah terima unit, pengembalian, atau pembatalan."
      >
        {selectedOrder && (
          <OrderProcessPanel
            key={selectedOrder.id}
            order={selectedOrder}
            paymentMethods={data.paymentMethods}
            onRefresh={() => loadMonitoring({})}
            onNotify={(type, text) => setMessage({ type, text })}
          />
        )}
      </FormSheet>
    </div>
  );
}
