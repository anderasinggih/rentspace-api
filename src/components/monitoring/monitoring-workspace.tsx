"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { OrderProcessPanel } from "@/components/orders/order-process-panel";
import type { OrderRowDto, PaymentMethodDto } from "@/components/orders/types";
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
  const [viewMode, setViewMode] = useState<"calendar" | "live">("calendar");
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
  const rentedNowIds = new Set<number>();
  for (const order of grouped.returns) {
    for (const item of order.order.items) {
      rentedNowIds.add(item.unitId);
    }
  }
  const availableUnitsCount = data.units.filter(
    (u) => u.operationalStatus === "available" && !rentedNowIds.has(u.id)
  ).length;

  const selectedOrder =
    data.runningOrders.find((order) => order.id === selectedOrderId) ??
    data.orders.find((order) => order.id === selectedOrderId) ??
    null;

  return (
    <div className="space-y-5 pb-6">
      {message && (
        <p
          className={
            message.type === "error"
              ? "rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
              : "rounded-xl bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          }
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={
                viewMode === "calendar"
                  ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              }
            >
              Jadwal
            </button>
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={
                viewMode === "live"
                  ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              }
            >
              Aktif ({totalRunning})
            </button>
          </div>

          {data.branches.length > 1 && (
            <select
              aria-label="Filter cabang"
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
              className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          )}

          {loading && <IosSpinner size="sm" label="Memuat" />}
        </div>

        <Link
          href="/orders"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Order Baru</span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-zinc-200/90 pb-4 sm:grid-cols-4 dark:border-zinc-800/90">
        <div>
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Sedang Disewa
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums text-[#007aff] dark:text-[#0a84ff]">
            {grouped.returns.length}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Menunggu Ambil
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
            {grouped.pickups.length}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Telat Kembali
          </p>
          <p
            className={
              grouped.overdueCount > 0
                ? "mt-0.5 text-2xl font-bold tabular-nums text-red-600 dark:text-red-400"
                : "mt-0.5 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
            }
          >
            {grouped.overdueCount}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Unit Siap Sewa
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {availableUnitsCount}{" "}
            <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
              / {data.units.length}
            </span>
          </p>
        </div>
      </div>

      {viewMode === "calendar" ? (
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
      ) : (
        <div className="space-y-6">
          <section className="space-y-1">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Sedang Disewa ({grouped.returns.length})
            </h2>
            {grouped.returns.length === 0 ? (
              <p className="border-t border-zinc-200/80 py-6 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                Tidak ada unit yang sedang disewa.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 border-t border-zinc-200/80 dark:divide-zinc-800/80 dark:border-zinc-800/80">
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

          <section className="space-y-1">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Menunggu Pengambilan ({grouped.pickups.length})
            </h2>
            {grouped.pickups.length === 0 ? (
              <p className="border-t border-zinc-200/80 py-6 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                Tidak ada jadwal pengambilan aktif.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 border-t border-zinc-200/80 dark:divide-zinc-800/80 dark:border-zinc-800/80">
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
      )}

      <FormSheet
        isOpen={selectedOrder !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedOrderId(null);
          }
        }}
        title={selectedOrder ? selectedOrder.bookingCode : "Proses Order"}
        subtitle="Pembayaran, serah terima, pengembalian, atau pembatalan."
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
