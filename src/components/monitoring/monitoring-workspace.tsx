"use client";

import { useEffect, useState } from "react";
import { OrderProcessPanel } from "@/components/orders/order-process-panel";
import type { OrderRowDto, PaymentMethodDto } from "@/components/orders/types";
import {
  FilterPrimaryLink,
  FilterSelect,
  FilterToolbar,
} from "@/components/ui/filter-controls";
import { FormSheet } from "@/components/ui/form-sheet";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { groupAndSortMonitoringOrders } from "@/lib/monitoring-countdown";
import {
  HorizontalTimeline,
  type HorizontalMaintenanceRow,
  type HorizontalUnitRow,
} from "./horizontal-timeline";
import { MonitoringOrderBar } from "./monitoring-order-bar";

export interface MonitoringWorkspaceData {
  generatedAt: string;
  selectedBranchId: number | null;
  monthKey: string;
  anchorDate: string;
  daysCount?: number;
  branches: Array<{ id: number; name: string }>;
  units: HorizontalUnitRow[];
  paymentMethods: PaymentMethodDto[];
  runningOrders: OrderRowDto[];
  orders: OrderRowDto[];
  maintenances: HorizontalMaintenanceRow[];
}

interface MonitoringWorkspaceProps {
  initialData: MonitoringWorkspaceData;
  canProcess?: boolean;
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function normalizeDaysCount(raw?: number): 7 | 14 | 30 {
  if (raw === 7 || raw === 14 || raw === 30) {
    return raw;
  }
  return 14;
}

export function MonitoringWorkspace({
  initialData,
  canProcess = true,
}: MonitoringWorkspaceProps) {
  const [data, setData] = useState<MonitoringWorkspaceData>(initialData);
  const [viewMode, setViewMode] = useState<"live" | "calendar">("live");
  const [daysCount, setDaysCount] = useState<7 | 14 | 30>(() =>
    normalizeDaysCount(initialData.daysCount)
  );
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
    anchorDate?: string;
    days?: 7 | 14 | 30;
  }) {
    setLoading(true);
    try {
      const branchId =
        next.branchId !== undefined ? next.branchId : data.selectedBranchId;
      const anchorDate = next.anchorDate ?? data.anchorDate;
      const nextDays = next.days ?? daysCount;

      const params = new URLSearchParams();
      params.set("branchId", branchId ? String(branchId) : "all");
      params.set("date", anchorDate);
      params.set("days", String(nextDays));

      const response = await fetch(`/api/monitoring?${params.toString()}`);
      if (!response.ok) {
        return;
      }
      const fresh = (await response.json()) as MonitoringWorkspaceData;
      setData(fresh);
      setDaysCount(normalizeDaysCount(fresh.daysCount ?? nextDays));
      setNowMs(Date.parse(fresh.generatedAt));
    } finally {
      setLoading(false);
    }
  }

  function shiftRange(deltaDays: number) {
    const d = new Date(`${data.anchorDate}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    void loadMonitoring({ anchorDate: toDateKey(d) });
  }

  function goToday() {
    void loadMonitoring({ anchorDate: toDateKey(new Date()) });
  }

  const grouped = groupAndSortMonitoringOrders(data.runningOrders, nowMs);
  const totalRunning = grouped.returns.length + grouped.pickups.length;
  const activeCalendarOrders = data.orders.filter(
    (order) => order.status.blocksSchedule
  );
  const selectedOrder =
    data.runningOrders.find((order) => order.id === selectedOrderId) ??
    data.orders.find((order) => order.id === selectedOrderId) ??
    null;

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

      <FilterToolbar>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <div className="inline-flex h-8 items-center rounded-lg bg-[#f5f5f7] p-0.5 dark:bg-black">
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={
                viewMode === "live"
                  ? "h-7 cursor-pointer rounded-md bg-white px-2.5 text-xs font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                  : "h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              Pantauan ({totalRunning})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={
                viewMode === "calendar"
                  ? "h-7 cursor-pointer rounded-md bg-white px-2.5 text-xs font-semibold text-zinc-900 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                  : "h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              Kalender
            </button>
          </div>

          {data.branches.length > 1 && (
            <FilterSelect
              aria-label="Filter cabang monitoring"
              value={
                data.selectedBranchId ? String(data.selectedBranchId) : "all"
              }
              onChange={(event) =>
                void loadMonitoring({
                  branchId:
                    event.target.value === "all"
                      ? null
                      : Number(event.target.value),
                })
              }
            >
              <option value="all">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </FilterSelect>
          )}

          {loading && <IosSpinner size="sm" label="Memuat jadwal" />}
        </div>

        <FilterPrimaryLink href="/orders">Order Baru</FilterPrimaryLink>
      </FilterToolbar>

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
        <HorizontalTimeline
          anchorDate={data.anchorDate}
          daysCount={daysCount}
          nowMs={nowMs}
          units={data.units}
          orders={activeCalendarOrders}
          maintenances={data.maintenances}
          canProcess={canProcess}
          onShiftDays={shiftRange}
          onGoToday={goToday}
          onChangeDaysCount={(nextDays) => {
            setDaysCount(nextDays);
            void loadMonitoring({ days: nextDays });
          }}
          onSelectOrder={(orderId) => setSelectedOrderId(orderId)}
        />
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
