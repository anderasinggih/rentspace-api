"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "react-aria-components";
import type { OrderRowDto } from "@/components/orders/types";

export interface HorizontalUnitRow {
  id: number;
  branchId: number;
  unitCode: string;
  color: string;
  operationalStatus: string;
  branch: { id: number; name: string; code?: string };
  unitModel: { id: number; name: string; storageSpec: string };
}

export interface HorizontalMaintenanceRow {
  id: number;
  unitId: number;
  title: string;
  startAt: string | Date;
  endAt: string | Date;
}

interface HorizontalTimelineProps {
  anchorDate: string;
  daysCount: 7 | 14 | 30;
  nowMs: number;
  units: HorizontalUnitRow[];
  orders: OrderRowDto[];
  maintenances: HorizontalMaintenanceRow[];
  canProcess: boolean;
  onShiftDays: (deltaDays: number) => void;
  onGoToday: () => void;
  onChangeDaysCount: (days: 7 | 14 | 30) => void;
  onSelectOrder: (orderId: number) => void;
}

interface TimelineBarItemProps {
  leftPct: number;
  widthPct: number;
  title: string;
  label: string;
  timeRange: string;
  toneClass: string;
  clickable?: boolean;
  onClick?: () => void;
}

function TimelineBarItem({
  leftPct,
  widthPct,
  title,
  label,
  timeRange,
  toneClass,
  clickable = true,
  onClick,
}: TimelineBarItemProps) {
  const ref = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    el.style.setProperty("--rp-bar-left", `${leftPct.toFixed(3)}%`);
    el.style.setProperty("--rp-bar-w", `${widthPct.toFixed(3)}%`);
  }, [leftPct, widthPct]);

  return (
    <button
      ref={ref}
      type="button"
      title={title}
      disabled={!clickable}
      onClick={onClick}
      className={`rp-tl-bar absolute top-2 bottom-2 z-10 flex items-center gap-1.5 overflow-hidden rounded-lg px-2.5 text-left transition hover:z-30 hover:opacity-90 ${toneClass} ${clickable ? "cursor-pointer" : "cursor-default"}`}
    >
      <span className="truncate text-[11px] font-semibold">{label}</span>
      <span className="hidden shrink-0 text-[10px] tabular-nums opacity-85 sm:inline">
        {timeRange}
      </span>
    </button>
  );
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatHm(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatDmHm(date: Date): string {
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")} ${formatHm(date)}`;
}

const GRID_WIDTH_CLASS: Record<7 | 14 | 30, string> = {
  7: "rp-tl-grid-7",
  14: "rp-tl-grid-14",
  30: "rp-tl-grid-30",
};

export function HorizontalTimeline({
  anchorDate,
  daysCount,
  nowMs,
  units,
  orders,
  maintenances,
  canProcess,
  onShiftDays,
  onGoToday,
  onChangeDaysCount,
  onSelectOrder,
}: HorizontalTimelineProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "ready" | "busy">(
    "all"
  );

  const todayKey = useMemo(() => toDateKey(new Date(nowMs)), [nowMs]);

  const busyNowUnitIds = useMemo(() => {
    const ids = new Set<number>();
    for (const order of orders) {
      if (order.status.code === "rent") {
        for (const item of order.items) {
          ids.add(item.unitId);
        }
      }
    }
    return ids;
  }, [orders]);

  const { days, viewStartMs, viewEndMs, totalMs } = useMemo(() => {
    const start = new Date(`${anchorDate}T00:00:00`);
    start.setHours(0, 0, 0, 0);
    const list: Array<{
      dateKey: string;
      weekday: string;
      dayMonth: string;
      isToday: boolean;
      isWeekend: boolean;
    }> = [];
    const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short" });

    for (let i = 0; i < daysCount; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = toDateKey(d);
      const dow = d.getDay();
      list.push({
        dateKey: key,
        weekday: weekdayFmt.format(d),
        dayMonth: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
        isToday: key === todayKey,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    const end = new Date(start);
    end.setDate(start.getDate() + daysCount);
    const startMs = start.getTime();
    const endMs = end.getTime();
    return {
      days: list,
      viewStartMs: startMs,
      viewEndMs: endMs,
      totalMs: Math.max(1, endMs - startMs),
    };
  }, [anchorDate, daysCount, todayKey]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((unit) => {
      const isMaintenance = unit.operationalStatus !== "available";
      const isRentedNow = busyNowUnitIds.has(unit.id);
      if (statusFilter === "ready" && (isMaintenance || isRentedNow)) {
        return false;
      }
      if (statusFilter === "busy" && !isRentedNow) {
        return false;
      }
      if (!q) {
        return true;
      }
      if (
        unit.unitCode.toLowerCase().includes(q) ||
        unit.unitModel.name.toLowerCase().includes(q) ||
        unit.branch.name.toLowerCase().includes(q)
      ) {
        return true;
      }
      return orders.some(
        (order) =>
          order.items.some((item) => item.unitId === unit.id) &&
          (order.customer.fullNameKtp.toLowerCase().includes(q) ||
            order.bookingCode.toLowerCase().includes(q))
      );
    });
  }, [units, orders, search, statusFilter, busyNowUnitIds]);

  function computeBarBounds(startVal: string | Date, endVal: string | Date) {
    const s = new Date(startVal).getTime();
    const e = new Date(endVal).getTime();
    if (e <= viewStartMs || s >= viewEndMs) {
      return null;
    }
    const effStart = Math.max(s, viewStartMs);
    const effEnd = Math.min(e, viewEndMs);
    const leftPct = ((effStart - viewStartMs) / totalMs) * 100;
    const widthPct = Math.max(1.8, ((effEnd - effStart) / totalMs) * 100);
    return { leftPct, widthPct, sDate: new Date(s), eDate: new Date(e) };
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1">
            <Button
              type="button"
              onPress={() => onShiftDays(-daysCount)}
              aria-label="Sebelumnya"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-zinc-200/85 text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              onPress={onGoToday}
              className="h-8 cursor-pointer rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Hari Ini
            </Button>
            <Button
              type="button"
              onPress={() => onShiftDays(daysCount)}
              aria-label="Berikutnya"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-zinc-200/85 text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="inline-flex items-center gap-0.5 rounded-xl bg-zinc-200/80 p-0.5 dark:bg-zinc-900">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDaysCount(d)}
                className={
                  daysCount === d
                    ? "h-7 cursor-pointer rounded-lg bg-zinc-900 px-2.5 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "h-7 cursor-pointer rounded-lg px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                }
              >
                {d}H
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-0.5 rounded-xl bg-zinc-200/80 p-0.5 dark:bg-zinc-900">
            {(
              [
                { id: "all", label: "Semua" },
                { id: "ready", label: "Siap" },
                { id: "busy", label: "Disewa" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={
                  statusFilter === opt.id
                    ? "h-7 cursor-pointer rounded-lg bg-zinc-900 px-2.5 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "h-7 cursor-pointer rounded-lg px-2.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-52">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari unit / penyewa..."
            className="h-8 w-full rounded-xl bg-zinc-200/75 pl-8 pr-3 text-xs text-zinc-900 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-[#007aff] dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-[#0a84ff]"
          />
        </div>
      </div>

      <div className="overflow-x-auto border-y border-zinc-200/90 dark:border-zinc-800/90">
        <div className={`w-full ${GRID_WIDTH_CLASS[daysCount]}`}>
          <div className="flex border-b border-zinc-200/90 dark:border-zinc-800/90">
            <div className="sticky left-0 z-20 flex w-[148px] shrink-0 items-center border-r border-zinc-200/90 bg-[#f5f5f7] px-2.5 py-2.5 text-xs font-semibold text-zinc-600 sm:w-[172px] dark:border-zinc-800/90 dark:bg-black dark:text-zinc-400">
              Unit ({filteredUnits.length})
            </div>
            <div className="flex flex-1">
              {days.map((day) => (
                <div
                  key={day.dateKey}
                  className={`flex-1 border-r border-zinc-200/60 py-2 text-center last:border-r-0 dark:border-zinc-800/60 ${
                    day.isToday
                      ? "bg-[#007aff]/10 dark:bg-[#0a84ff]/15"
                      : day.isWeekend
                        ? "bg-zinc-200/35 dark:bg-zinc-900/50"
                        : ""
                  }`}
                >
                  <div
                    className={
                      day.isToday
                        ? "text-[10px] font-semibold text-[#007aff] dark:text-[#0a84ff]"
                        : "text-[10px] font-medium text-zinc-500 dark:text-zinc-400"
                    }
                  >
                    {day.weekday}
                  </div>
                  <div
                    className={
                      day.isToday
                        ? "mt-0.5 inline-flex items-center justify-center rounded-full bg-[#007aff] px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums text-white dark:bg-[#0a84ff]"
                        : "mt-0.5 text-[11px] font-semibold leading-none tabular-nums text-zinc-900 dark:text-zinc-100"
                    }
                  >
                    {day.dayMonth}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filteredUnits.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                Tidak ada unit.
              </div>
            ) : (
              filteredUnits.map((unit) => {
                const unitOrders = orders.filter((order) =>
                  order.items.some((item) => item.unitId === unit.id)
                );
                const unitMaint = maintenances.filter(
                  (m) => m.unitId === unit.id
                );
                const isRentedNow = busyNowUnitIds.has(unit.id);
                const isAvailable = unit.operationalStatus === "available";

                return (
                  <div key={unit.id} className="flex min-h-[56px]">
                    <div className="sticky left-0 z-20 flex w-[148px] shrink-0 flex-col justify-center border-r border-zinc-200/90 bg-[#f5f5f7] px-2.5 py-2 sm:w-[172px] dark:border-zinc-800/90 dark:bg-black">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              !isAvailable
                                ? "bg-zinc-400"
                                : isRentedNow
                                  ? "bg-[#007aff] dark:bg-[#0a84ff]"
                                  : "bg-emerald-500"
                            }`}
                          />
                          <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {unit.unitModel.name}
                          </p>
                        </div>
                        {isAvailable && (
                          <Link
                            href={`/orders?create=1&branchId=${unit.branchId}&unitId=${unit.id}&date=${anchorDate}`}
                            className="shrink-0 rounded-md bg-zinc-200/90 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-900 transition-colors hover:bg-[#007aff] hover:text-white dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-[#0a84ff]"
                          >
                            +Sewa
                          </Link>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                        {unit.branch.code ? `${unit.branch.code} · ` : ""}
                        {unit.unitCode} · {unit.unitModel.storageSpec}
                      </p>
                    </div>

                    <div className="relative flex-1">
                      <div className="absolute inset-0 flex">
                        {days.map((day) =>
                          isAvailable ? (
                            <Link
                              key={day.dateKey}
                              href={`/orders?create=1&branchId=${unit.branchId}&unitId=${unit.id}&date=${day.dateKey}`}
                              title={`Buat order ${unit.unitModel.name} mulai ${day.dayMonth}`}
                              className={`h-full flex-1 border-r border-zinc-200/50 transition-colors last:border-r-0 hover:bg-[#007aff]/10 dark:border-zinc-800/50 dark:hover:bg-[#0a84ff]/15 ${
                                day.isToday
                                  ? "bg-[#007aff]/[0.05] dark:bg-[#0a84ff]/[0.07]"
                                  : day.isWeekend
                                    ? "bg-zinc-200/20 dark:bg-zinc-900/25"
                                    : ""
                              }`}
                            />
                          ) : (
                            <div
                              key={day.dateKey}
                              className={`h-full flex-1 border-r border-zinc-200/50 last:border-r-0 dark:border-zinc-800/50 ${
                                day.isToday
                                  ? "bg-[#007aff]/[0.05] dark:bg-[#0a84ff]/[0.07]"
                                  : day.isWeekend
                                    ? "bg-zinc-200/20 dark:bg-zinc-900/25"
                                    : ""
                              }`}
                            />
                          )
                        )}
                      </div>

                      {unitOrders.map((order) => {
                        const bounds = computeBarBounds(
                          order.startAt,
                          order.endAt
                        );
                        if (!bounds) {
                          return null;
                        }
                        const isLate =
                          order.status.code === "rent" &&
                          bounds.eDate.getTime() < nowMs;
                        const toneClass = isLate
                          ? "bg-red-600 text-white dark:bg-red-500"
                          : order.status.code === "rent"
                            ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950"
                            : order.status.code === "paid"
                              ? "bg-[#007aff] text-white dark:bg-[#0a84ff]"
                              : order.status.code === "pending"
                                ? "bg-amber-500 text-zinc-950"
                                : "bg-zinc-400 text-zinc-950";
                        const firstName =
                          order.customer.fullNameKtp.trim().split(/\s+/)[0] ||
                          order.customer.fullNameKtp;
                        return (
                          <TimelineBarItem
                            key={order.id}
                            leftPct={bounds.leftPct}
                            widthPct={bounds.widthPct}
                            title={`${order.customer.fullNameKtp} (${order.bookingCode}) · ${formatDmHm(bounds.sDate)} – ${formatDmHm(bounds.eDate)}`}
                            label={firstName}
                            timeRange={`${formatHm(bounds.sDate)}–${formatHm(bounds.eDate)}`}
                            toneClass={toneClass}
                            clickable={canProcess}
                            onClick={() => {
                              if (canProcess) {
                                onSelectOrder(order.id);
                              }
                            }}
                          />
                        );
                      })}

                      {unitMaint.map((maint) => {
                        const bounds = computeBarBounds(
                          maint.startAt,
                          maint.endAt
                        );
                        if (!bounds) {
                          return null;
                        }
                        return (
                          <TimelineBarItem
                            key={`m-${maint.id}`}
                            leftPct={bounds.leftPct}
                            widthPct={bounds.widthPct}
                            title={`Servis: ${maint.title} · ${formatDmHm(bounds.sDate)} – ${formatDmHm(bounds.eDate)}`}
                            label={`Servis: ${maint.title}`}
                            timeRange={`${formatHm(bounds.sDate)}–${formatHm(bounds.eDate)}`}
                            toneClass="bg-zinc-500 text-white dark:bg-zinc-700"
                            clickable={false}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
