"use client";

import { useState } from "react";
import type { DashboardHeatmapWeek } from "@/services/dashboard.service";

interface ActivityHeatmapProps {
  year: number;
  availableYears: number[];
  weeks: DashboardHeatmapWeek[];
  totalOrders: number;
  onSelectYear: (year: number) => void;
}

const DAY_LABELS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;

function getCellToneClass(count: number, inYear: boolean): string {
  if (!inYear) {
    return "bg-transparent";
  }
  if (count <= 0) {
    return "bg-zinc-200/80 dark:bg-zinc-800/80";
  }
  if (count === 1) {
    return "bg-emerald-200 dark:bg-emerald-950";
  }
  if (count <= 4) {
    return "bg-emerald-300 dark:bg-emerald-800";
  }
  if (count <= 8) {
    return "bg-emerald-500 dark:bg-emerald-600";
  }
  return "bg-emerald-700 dark:bg-emerald-400";
}

export function ActivityHeatmap({
  year,
  availableYears,
  weeks,
  totalOrders,
  onSelectYear,
}: ActivityHeatmapProps) {
  const [hovered, setHovered] = useState<{
    count: number;
    label: string;
  } | null>(null);

  return (
    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 dark:border-zinc-800/90 dark:bg-[#121214]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Yearly Activity Monitor
          </h3>
          <span className="text-xs font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
            {hovered
              ? `${hovered.count} Orders`
              : `${totalOrders.toLocaleString("id-ID")} Orders`}
          </span>
          <span
            className={
              hovered
                ? "whitespace-nowrap text-[11px] text-zinc-500 opacity-100 transition-opacity dark:text-zinc-400"
                : "whitespace-nowrap text-[11px] text-zinc-500 opacity-0 transition-opacity dark:text-zinc-400"
            }
          >
            {hovered?.label ?? "---"}
          </span>
        </div>

        <div className="rp-no-scrollbar flex items-center gap-1 overflow-x-auto">
          {availableYears.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => onSelectYear(y)}
              className={
                year === y
                  ? "cursor-pointer rounded-md bg-[#007aff]/12 px-2 py-1 text-[11px] font-medium text-[#007aff] transition-colors dark:bg-[#0a84ff]/15 dark:text-[#0a84ff]"
                  : "cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      <div
        className="rp-no-scrollbar -mx-1 overflow-x-auto px-1 pb-1"
        onMouseLeave={() => setHovered(null)}
      >
        <div className="inline-flex min-w-[780px] items-start gap-2">
          <div className="grid grid-rows-7 gap-[3px] pt-0.5 text-[9px] font-medium leading-[12px] text-zinc-400 dark:text-zinc-500">
            {DAY_LABELS.map((label, idx) => (
              <span
                key={label}
                className={idx % 2 === 1 ? "h-3 leading-3" : "h-3 opacity-0"}
              >
                {label}
              </span>
            ))}
          </div>

          <div className="flex flex-1 gap-[3px]">
            {weeks.map((week) => (
              <div key={week.weekKey} className="grid grid-rows-7 gap-[3px]">
                {week.cells.map((cell) => (
                  <button
                    key={cell.dateKey}
                    type="button"
                    disabled={!cell.inYear}
                    aria-label={
                      cell.inYear
                        ? `${cell.count} transaksi pada ${cell.label}`
                        : undefined
                    }
                    onMouseEnter={() => {
                      if (cell.inYear) {
                        setHovered({ count: cell.count, label: cell.label });
                      }
                    }}
                    onFocus={() => {
                      if (cell.inYear) {
                        setHovered({ count: cell.count, label: cell.label });
                      }
                    }}
                    onClick={() => {
                      if (cell.inYear) {
                        setHovered({ count: cell.count, label: cell.label });
                      }
                    }}
                    className={`h-3 w-3 rounded-[3px] transition-opacity focus:outline-none ${getCellToneClass(
                      cell.count,
                      cell.inYear
                    )} ${cell.inYear ? "cursor-pointer hover:opacity-80" : "cursor-default"}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-end gap-1.5 border-t border-zinc-200/80 pt-3 text-[10px] text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
        <span>Less</span>
        <div className="flex gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-zinc-200/80 dark:bg-zinc-800/80" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-950" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-300 dark:bg-emerald-800" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500 dark:bg-emerald-600" />
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-700 dark:bg-emerald-400" />
        </div>
        <span>More</span>
      </div>
    </div>
  );
}
