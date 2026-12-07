"use client";

import { useState } from "react";
import type { DashboardChartPoint } from "@/lib/dashboard-metrics";
import { formatRupiah } from "@/lib/format";

interface DashboardChartProps {
  series: DashboardChartPoint[];
  totalIncome: number;
  totalExpense: number;
  totalProfit: number;
  totalPaymentCount: number;
  timeframeLabel: string;
}

type ChartMode = "profit" | "cashflow";

function formatCompactAxis(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs === 0) {
    return "0";
  }
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}${abs}`;
}

function niceScaleStep(rawMax: number): number {
  if (rawMax <= 0) {
    return 100_000;
  }
  const rough = rawMax / 4;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const fraction = rough / pow10;
  if (fraction <= 1) {
    return pow10;
  }
  if (fraction <= 2) {
    return 2 * pow10;
  }
  if (fraction <= 5) {
    return 5 * pow10;
  }
  return 10 * pow10;
}

export function DashboardChart({
  series,
  totalIncome,
  totalExpense,
  totalProfit,
  totalPaymentCount,
  timeframeLabel,
}: DashboardChartProps) {
  const [mode, setMode] = useState<ChartMode>("cashflow");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const selectedPoint =
    activeIndex !== null && series[activeIndex] ? series[activeIndex] : null;

  const width = 640;
  const height = 220;
  const padLeft = 52;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 28;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  let maxVal = 0;
  let minVal = 0;

  if (mode === "cashflow") {
    for (const point of series) {
      if (point.income > maxVal) {
        maxVal = point.income;
      }
      if (point.expense > maxVal) {
        maxVal = point.expense;
      }
    }
  } else {
    for (const point of series) {
      if (point.profit > maxVal) {
        maxVal = point.profit;
      }
      if (point.profit < minVal) {
        minVal = point.profit;
      }
    }
  }

  const maxAbs = Math.max(maxVal, Math.abs(minVal));
  const step = niceScaleStep(maxAbs);
  const yMax = Math.max(step, Math.ceil(maxVal / step) * step);
  const yMin = minVal < 0 ? -Math.ceil(Math.abs(minVal) / step) * step : 0;
  const ySpan = Math.max(1, yMax - yMin);

  const yToPx = (val: number) =>
    padTop + ((yMax - val) / ySpan) * plotHeight;
  const zeroY = yToPx(0);

  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax; v += step) {
    yTicks.push(v);
  }
  if (yTicks.length > 6) {
    const stride = Math.ceil(yTicks.length / 5);
    const filtered = yTicks.filter((_, idx) => idx % stride === 0);
    if (filtered[filtered.length - 1] !== yMax) {
      filtered.push(yMax);
    }
    yTicks.splice(0, yTicks.length, ...filtered);
  }

  const count = Math.max(1, series.length);
  const slotWidth = plotWidth / count;
  const xLabelStride =
    count <= 8 ? 1 : count <= 14 ? 2 : Math.ceil(count / 6);

  const hasAnyData = series.some(
    (point) => point.income > 0 || point.expense > 0
  );

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-tight sm:text-sm">
            {mode === "cashflow" ? "Arus Kas Pembayaran" : "Tren Profit Bersih"}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {selectedPoint
              ? `${selectedPoint.label} · ${selectedPoint.paymentCount} pembayaran`
              : `${timeframeLabel} · berbasis waktu pembayaran`}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-[#f5f5f7] p-0.5 dark:bg-black">
          <button
            type="button"
            onClick={() => setMode("cashflow")}
            className={
              mode === "cashflow"
                ? "cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                : "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }
          >
            Arus Kas
          </button>
          <button
            type="button"
            onClick={() => setMode("profit")}
            className={
              mode === "profit"
                ? "cursor-pointer rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                : "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            }
          >
            Profit
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-[#f5f5f7] px-3 py-2 text-xs dark:bg-black">
        <div className="min-w-0">
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Pemasukan
          </p>
          <p className="truncate font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatRupiah(selectedPoint ? selectedPoint.income : totalIncome)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Pengeluaran
          </p>
          <p className="truncate font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
            {formatRupiah(selectedPoint ? selectedPoint.expense : totalExpense)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
            Profit Bersih ({selectedPoint ? selectedPoint.paymentCount : totalPaymentCount}x)
          </p>
          <p
            className={
              (selectedPoint ? selectedPoint.profit : totalProfit) >= 0
                ? "truncate font-semibold tabular-nums text-[#007aff] dark:text-[#0a84ff]"
                : "truncate font-semibold tabular-nums text-red-600 dark:text-red-400"
            }
          >
            {formatRupiah(selectedPoint ? selectedPoint.profit : totalProfit)}
          </p>
        </div>
      </div>

      <div
        className="mt-3 w-full"
        onMouseLeave={() => setActiveIndex(null)}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Grafik arus kas dan profit berbasis waktu pembayaran"
          className="h-52 w-full select-none sm:h-60"
        >
          {yTicks.map((tick) => {
            const y = yToPx(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  className={
                    isZero
                      ? "stroke-zinc-300 dark:stroke-zinc-700"
                      : "stroke-zinc-200/80 dark:stroke-zinc-800"
                  }
                  strokeWidth={isZero ? 1.2 : 1}
                  strokeDasharray={isZero ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-zinc-400 text-[10px] tabular-nums dark:fill-zinc-500"
                >
                  {formatCompactAxis(tick)}
                </text>
              </g>
            );
          })}

          {series.map((point, index) => {
            const xCenter = padLeft + slotWidth * index + slotWidth / 2;
            const isSelected = activeIndex === index;
            const showLabel =
              index % xLabelStride === 0 || index === series.length - 1;

            if (mode === "cashflow") {
              const pairGap = slotWidth > 16 ? 2 : 1;
              const barW = Math.max(
                2,
                Math.min(14, (slotWidth * 0.72 - pairGap) / 2)
              );
              const incomeH = Math.max(0, zeroY - yToPx(point.income));
              const expenseH = Math.max(0, zeroY - yToPx(point.expense));

              return (
                <g
                  key={point.key}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() =>
                    setActiveIndex((prev) => (prev === index ? null : index))
                  }
                  className="cursor-pointer"
                >
                  <rect
                    x={padLeft + slotWidth * index}
                    y={padTop}
                    width={slotWidth}
                    height={plotHeight}
                    className={
                      isSelected
                        ? "fill-zinc-900/5 dark:fill-white/5"
                        : "fill-transparent"
                    }
                  />
                  {point.income > 0 && (
                    <rect
                      x={xCenter - pairGap / 2 - barW}
                      y={yToPx(point.income)}
                      width={barW}
                      height={Math.max(2, incomeH)}
                      rx={2}
                      className={
                        isSelected
                          ? "fill-emerald-500 dark:fill-emerald-400"
                          : "fill-emerald-600/85 dark:fill-emerald-500/85"
                      }
                    />
                  )}
                  {point.expense > 0 && (
                    <rect
                      x={xCenter + pairGap / 2}
                      y={yToPx(point.expense)}
                      width={barW}
                      height={Math.max(2, expenseH)}
                      rx={2}
                      className={
                        isSelected
                          ? "fill-zinc-500 dark:fill-zinc-400"
                          : "fill-zinc-400/80 dark:fill-zinc-600"
                      }
                    />
                  )}
                  {showLabel && (
                    <text
                      x={xCenter}
                      y={height - 8}
                      textAnchor="middle"
                      className={
                        isSelected
                          ? "fill-zinc-900 text-[9.5px] font-semibold dark:fill-zinc-100"
                          : "fill-zinc-400 text-[9.5px] dark:fill-zinc-500"
                      }
                    >
                      {point.shortLabel}
                    </text>
                  )}
                </g>
              );
            }

            const barW = Math.max(3, Math.min(20, slotWidth * 0.58));
            const valY = yToPx(point.profit);
            const rectY = point.profit >= 0 ? valY : zeroY;
            const rectH = Math.abs(zeroY - valY);

            return (
              <g
                key={point.key}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() =>
                  setActiveIndex((prev) => (prev === index ? null : index))
                }
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + slotWidth * index}
                  y={padTop}
                  width={slotWidth}
                  height={plotHeight}
                  className={
                    isSelected
                      ? "fill-zinc-900/5 dark:fill-white/5"
                      : "fill-transparent"
                  }
                />
                {point.profit !== 0 && (
                  <rect
                    x={xCenter - barW / 2}
                    y={rectY}
                    width={barW}
                    height={Math.max(2, rectH)}
                    rx={2.5}
                    className={
                      point.profit >= 0
                        ? isSelected
                          ? "fill-[#007aff] dark:fill-[#0a84ff]"
                          : "fill-[#007aff]/85 dark:fill-[#0a84ff]/85"
                        : isSelected
                          ? "fill-red-500"
                          : "fill-red-500/80"
                    }
                  />
                )}
                {showLabel && (
                  <text
                    x={xCenter}
                    y={height - 8}
                    textAnchor="middle"
                    className={
                      isSelected
                        ? "fill-zinc-900 text-[9.5px] font-semibold dark:fill-zinc-100"
                        : "fill-zinc-400 text-[9.5px] dark:fill-zinc-500"
                    }
                  >
                    {point.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {!hasAnyData && (
          <p className="mt-1 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
            Belum ada pembayaran atau catatan kas pada rentang waktu ini.
          </p>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        {mode === "cashflow" ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-emerald-600 dark:bg-emerald-500" />
              <span>Pemasukan</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-zinc-400 dark:bg-zinc-600" />
              <span>Pengeluaran</span>
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-[#007aff] dark:bg-[#0a84ff]" />
              <span>Profit Positif</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-red-500" />
              <span>Defisit</span>
            </span>
          </div>
        )}
        <span>Ketuk atau arahkan ke batang grafik untuk detail</span>
      </div>
    </section>
  );
}
