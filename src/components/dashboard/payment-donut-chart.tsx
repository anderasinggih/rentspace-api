"use client";

import { PieChart } from "lucide-react";
import { useMemo, useState } from "react";
import type { DashboardMethodBreakdown } from "@/lib/dashboard-metrics";
import { formatRupiah } from "@/lib/format";

interface PaymentDonutChartProps {
  methods: DashboardMethodBreakdown[];
}

const SLICE_STROKES = [
  "stroke-[#0071e3] dark:stroke-[#0a84ff]",
  "stroke-emerald-500",
  "stroke-amber-500",
  "stroke-red-500",
  "stroke-zinc-500",
];

const SLICE_DOTS = [
  "bg-[#0071e3] dark:bg-[#0a84ff]",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-red-500",
  "bg-zinc-500",
];

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function PaymentDonutChart({ methods }: PaymentDonutChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalCount = useMemo(
    () => methods.reduce((sum, item) => sum + item.count, 0),
    [methods]
  );

  const segments = useMemo(() => {
    if (totalCount === 0) {
      return [];
    }
    let accRatio = 0;
    return methods.map((item, idx) => {
      const ratio = item.count / totalCount;
      const length = Math.max(0, ratio * CIRCUMFERENCE - (methods.length > 1 ? 2 : 0));
      const offset = -accRatio * CIRCUMFERENCE;
      accRatio += ratio;
      return {
        ...item,
        idx,
        length,
        offset,
        strokeClass: SLICE_STROKES[idx % SLICE_STROKES.length],
        dotClass: SLICE_DOTS[idx % SLICE_DOTS.length],
      };
    });
  }, [methods, totalCount]);

  const activeItem =
    hoveredIdx !== null ? segments[hoveredIdx] ?? null : null;

  return (
    <div className="flex h-full min-h-[260px] flex-col rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-5 dark:border-zinc-800/90 dark:bg-[#121214]">
      <h3 className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
        Metode Pembayaran
      </h3>

      {segments.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-zinc-400 dark:text-zinc-500">
          <PieChart className="mb-2 h-8 w-8 stroke-[1.3]" />
          <span className="text-xs">Belum ada data pembayaran</span>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-between gap-3">
          <div className="relative flex h-[148px] w-[148px] items-center justify-center">
            <svg
              viewBox="0 0 140 140"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label="Distribusi metode pembayaran"
            >
              <circle
                cx={70}
                cy={70}
                r={RADIUS}
                fill="none"
                strokeWidth={16}
                className="stroke-zinc-100 dark:stroke-zinc-800/80"
              />
              {segments.map((seg) => {
                const dimmed = hoveredIdx !== null && hoveredIdx !== seg.idx;
                return (
                  <circle
                    key={seg.methodName}
                    cx={70}
                    cy={70}
                    r={RADIUS}
                    fill="none"
                    strokeWidth={hoveredIdx === seg.idx ? 19 : 16}
                    strokeDasharray={`${seg.length} ${CIRCUMFERENCE}`}
                    strokeDashoffset={seg.offset}
                    onMouseEnter={() => setHoveredIdx(seg.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`cursor-pointer transition-all duration-150 ${seg.strokeClass} ${
                      dimmed ? "opacity-35" : "opacity-100"
                    }`}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="max-w-[84px] truncate text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                {activeItem ? activeItem.methodName : "Total Trx"}
              </span>
              <span className="mt-0.5 text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {activeItem ? activeItem.count : totalCount}
              </span>
              {activeItem && (
                <span className="text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {activeItem.sharePercent}%
                </span>
              )}
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px]">
            {segments.map((seg) => (
              <button
                key={seg.methodName}
                type="button"
                onMouseEnter={() => setHoveredIdx(seg.idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() =>
                  setHoveredIdx((prev) => (prev === seg.idx ? null : seg.idx))
                }
                title={formatRupiah(seg.amount)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-600 transition-colors hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
              >
                <span className={`h-2 w-2 rounded-full ${seg.dotClass}`} />
                <span className="font-medium">{seg.methodName}</span>
                <span className="tabular-nums text-zinc-400 dark:text-zinc-500">
                  ({seg.count})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
