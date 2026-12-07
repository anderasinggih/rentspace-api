"use client";

import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/lib/format";

export type LineTone = "blue" | "emerald" | "zinc" | "amber";

export interface LineSeriesDef {
  id: string;
  label: string;
  tone: LineTone;
  values: number[];
  summaryValue: number;
  dashed?: boolean;
  area?: boolean;
}

export interface LinePointMeta {
  key: string;
  label: string;
  shortLabel: string;
  sublabel?: string;
}

interface DashboardLineChartProps {
  title: string;
  subtitle: string;
  points: LinePointMeta[];
  lines: LineSeriesDef[];
  valueFormat: "currency" | "count";
  height?: number;
  minPointSpacing?: number;
  headerRight?: React.ReactNode;
  emptyText?: string;
}

const STROKE_CLASS: Record<LineTone, string> = {
  blue: "stroke-[#007aff] dark:stroke-[#0a84ff]",
  emerald: "stroke-emerald-600 dark:stroke-emerald-400",
  zinc: "stroke-zinc-500 dark:stroke-zinc-400",
  amber: "stroke-amber-600 dark:stroke-amber-400",
};

const FILL_CLASS: Record<LineTone, string> = {
  blue: "fill-[#007aff] dark:fill-[#0a84ff]",
  emerald: "fill-emerald-600 dark:fill-emerald-400",
  zinc: "fill-zinc-500 dark:fill-zinc-400",
  amber: "fill-amber-600 dark:fill-amber-400",
};

const TEXT_CLASS: Record<LineTone, string> = {
  blue: "text-[#007aff] dark:text-[#0a84ff]",
  emerald: "text-emerald-600 dark:text-emerald-400",
  zinc: "text-zinc-700 dark:text-zinc-300",
  amber: "text-amber-600 dark:text-amber-400",
};

const DOT_BG_CLASS: Record<LineTone, string> = {
  blue: "bg-[#007aff] dark:bg-[#0a84ff]",
  emerald: "bg-emerald-600 dark:bg-emerald-400",
  zinc: "bg-zinc-500 dark:bg-zinc-400",
  amber: "bg-amber-600 dark:bg-amber-400",
};

function formatCompactCurrency(value: number): string {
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

function formatAxisValue(value: number, mode: "currency" | "count"): string {
  if (mode === "count") {
    return String(Math.round(value));
  }
  return formatCompactCurrency(value);
}

function formatFullValue(value: number, mode: "currency" | "count"): string {
  if (mode === "count") {
    return `${value.toLocaleString("id-ID")}`;
  }
  return formatRupiah(value);
}

function niceStep(rawMax: number, mode: "currency" | "count"): number {
  if (mode === "count") {
    if (rawMax <= 4) {
      return 1;
    }
    const rough = rawMax / 4;
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    if (frac <= 1) {
      return pow10;
    }
    if (frac <= 2) {
      return 2 * pow10;
    }
    if (frac <= 5) {
      return 5 * pow10;
    }
    return 10 * pow10;
  }

  if (rawMax <= 0) {
    return 100_000;
  }
  const rough = rawMax / 4;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow10;
  if (frac <= 1) {
    return pow10;
  }
  if (frac <= 2) {
    return 2 * pow10;
  }
  if (frac <= 5) {
    return 5 * pow10;
  }
  return 10 * pow10;
}

function buildLinePath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) {
    return "";
  }
  return coords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
}

function buildAreaPath(
  coords: Array<{ x: number; y: number }>,
  baselineY: number
): string {
  if (coords.length < 2) {
    return "";
  }
  const first = coords[0];
  const last = coords[coords.length - 1];
  const line = buildLinePath(coords);
  return `${line} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
}

export function DashboardLineChart({
  title,
  subtitle,
  points,
  lines,
  valueFormat,
  height = 224,
  minPointSpacing = 52,
  headerRight,
  emptyText = "Belum ada data pada rentang waktu ini.",
}: DashboardLineChartProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(520);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) {
      return;
    }

    const updateWidth = () => {
      const next = Math.max(220, Math.floor(el.clientWidth));
      setViewportWidth(next);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const firstKey = points[0]?.key ?? "";
  const lastKey = points[points.length - 1]?.key ?? "";

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) {
      return;
    }
    el.scrollLeft = el.scrollWidth;
  }, [firstKey, lastKey, points.length, viewportWidth]);

  const safeActiveIndex =
    activeIndex !== null && activeIndex < points.length ? activeIndex : null;
  const activePoint =
    safeActiveIndex !== null ? points[safeActiveIndex] ?? null : null;

  const yAxisWidth = valueFormat === "currency" ? 48 : 34;
  const padTop = 14;
  const padBottom = 26;
  const padX = 20;
  const plotHeight = height - padTop - padBottom;

  const pointCount = points.length;
  const requiredWidth =
    pointCount > 1
      ? (pointCount - 1) * minPointSpacing + padX * 2
      : viewportWidth;
  const plotWidth = Math.max(viewportWidth, requiredWidth);
  const isScrollable = plotWidth > viewportWidth + 2;

  let maxVal = 0;
  let minVal = 0;
  let hasNonZero = false;

  for (const line of lines) {
    for (const val of line.values) {
      if (val !== 0) {
        hasNonZero = true;
      }
      if (val > maxVal) {
        maxVal = val;
      }
      if (val < minVal) {
        minVal = val;
      }
    }
  }

  const maxAbs = Math.max(maxVal, Math.abs(minVal));
  const step = niceStep(maxAbs, valueFormat);
  const yMax = Math.max(
    valueFormat === "count" ? Math.max(4, step) : step,
    Math.ceil(maxVal / step) * step
  );
  const yMin = minVal < 0 ? -Math.ceil(Math.abs(minVal) / step) * step : 0;
  const ySpan = Math.max(1, yMax - yMin);

  const yToPx = (val: number) =>
    padTop + ((yMax - val) / ySpan) * plotHeight;
  const zeroY = yToPx(0);

  const rawTicks: number[] = [];
  for (let v = yMin; v <= yMax; v += step) {
    rawTicks.push(v);
  }
  const yTicks =
    rawTicks.length > 6
      ? rawTicks.filter(
          (val, idx) =>
            idx % Math.ceil(rawTicks.length / 5) === 0 || val === yMax || val === 0
        )
      : rawTicks;

  const xForIndex = (index: number): number => {
    if (pointCount <= 1) {
      return plotWidth / 2;
    }
    return padX + (index / (pointCount - 1)) * (plotWidth - padX * 2);
  };

  const slotWidth =
    pointCount > 1 ? (plotWidth - padX * 2) / (pointCount - 1) : plotWidth;
  const labelStride =
    slotWidth >= 48 ? 1 : Math.ceil(54 / Math.max(12, slotWidth));

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold tracking-tight sm:text-sm">
            {title}
          </h2>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {activePoint
              ? `${activePoint.label}${activePoint.sublabel ? ` · ${activePoint.sublabel}` : ""}`
              : subtitle}
          </p>
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl bg-[#f5f5f7] px-3 py-2 text-xs dark:bg-black">
        {lines.map((line) => {
          const val =
            safeActiveIndex !== null
              ? (line.values[safeActiveIndex] ?? 0)
              : line.summaryValue;
          const isNegativeCurrency = valueFormat === "currency" && val < 0;
          return (
            <div key={line.id} className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${DOT_BG_CLASS[line.tone]}`}
                />
                <span className="truncate">{line.label}</span>
              </div>
              <p
                className={
                  isNegativeCurrency
                    ? "truncate font-semibold tabular-nums text-red-600 dark:text-red-400"
                    : `truncate font-semibold tabular-nums ${TEXT_CLASS[line.tone]}`
                }
              >
                {formatFullValue(val, valueFormat)}
              </p>
            </div>
          );
        })}
      </div>

      <div
        className="mt-3 flex min-w-0 items-stretch"
        onMouseLeave={() => setActiveIndex(null)}
      >
        <div className="shrink-0 select-none">
          <svg
            width={yAxisWidth}
            height={height}
            viewBox={`0 0 ${yAxisWidth} ${height}`}
            aria-hidden="true"
            className="block"
          >
            {yTicks.map((tick) => {
              const y = yToPx(tick);
              return (
                <text
                  key={tick}
                  x={yAxisWidth - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-zinc-400 text-[10px] tabular-nums dark:fill-zinc-500"
                >
                  {formatAxisValue(tick, valueFormat)}
                </text>
              );
            })}
          </svg>
        </div>

        <div
          ref={scrollContainerRef}
          className="min-w-0 flex-1 overflow-x-auto"
        >
          <svg
            width={plotWidth}
            height={height}
            viewBox={`0 0 ${plotWidth} ${height}`}
            role="img"
            aria-label={title}
            className="block select-none"
          >
            {yTicks.map((tick) => {
              const y = yToPx(tick);
              const isZero = tick === 0;
              return (
                <line
                  key={tick}
                  x1={0}
                  x2={plotWidth}
                  y1={y}
                  y2={y}
                  className={
                    isZero
                      ? "stroke-zinc-300 dark:stroke-zinc-700"
                      : "stroke-zinc-200/80 dark:stroke-zinc-800"
                  }
                  strokeWidth={isZero ? 1.15 : 1}
                  strokeDasharray={isZero ? undefined : "3 3"}
                />
              );
            })}

            {safeActiveIndex !== null && (
              <line
                x1={xForIndex(safeActiveIndex)}
                x2={xForIndex(safeActiveIndex)}
                y1={padTop}
                y2={padTop + plotHeight}
                className="stroke-zinc-400/70 dark:stroke-zinc-600"
                strokeWidth={1}
                strokeDasharray="2 2"
              />
            )}

            {lines.map((line) => {
              const coords = points.map((_, idx) => ({
                x: xForIndex(idx),
                y: yToPx(line.values[idx] ?? 0),
              }));
              const pathD = buildLinePath(coords);
              const areaD = line.area ? buildAreaPath(coords, zeroY) : "";

              return (
                <g key={line.id}>
                  {areaD && (
                    <path
                      d={areaD}
                      className={FILL_CLASS[line.tone]}
                      fillOpacity={0.07}
                    />
                  )}
                  {pathD && (
                    <path
                      d={pathD}
                      fill="none"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={line.dashed ? "4 3" : undefined}
                      className={STROKE_CLASS[line.tone]}
                    />
                  )}
                  {coords.map((pt, idx) => {
                    const isFocused = safeActiveIndex === idx;
                    const showStaticDot = pointCount <= 16;
                    if (!isFocused && !showStaticDot) {
                      return null;
                    }
                    return (
                      <circle
                        key={`${line.id}-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={isFocused ? 4.5 : 2.5}
                        strokeWidth={isFocused ? 2 : 0}
                        className={
                          isFocused
                            ? `${FILL_CLASS[line.tone]} stroke-white dark:stroke-[#1c1c1e]`
                            : FILL_CLASS[line.tone]
                        }
                      />
                    );
                  })}
                </g>
              );
            })}

            {points.map((point, idx) => {
              const x = xForIndex(idx);
              const isFocused = safeActiveIndex === idx;
              const showLabel =
                idx % labelStride === 0 || idx === pointCount - 1;
              const hitX =
                idx === 0 ? 0 : x - slotWidth / 2;
              const hitWidth =
                pointCount <= 1
                  ? plotWidth
                  : idx === 0
                    ? x + slotWidth / 2
                    : idx === pointCount - 1
                      ? plotWidth - (x - slotWidth / 2)
                      : slotWidth;

              return (
                <g
                  key={point.key}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() =>
                    setActiveIndex((prev) => (prev === idx ? null : idx))
                  }
                  className="cursor-pointer"
                >
                  <rect
                    x={hitX}
                    y={padTop}
                    width={Math.max(1, hitWidth)}
                    height={plotHeight + padBottom}
                    className="fill-transparent"
                  />
                  {showLabel && (
                    <text
                      x={x}
                      y={height - 7}
                      textAnchor={
                        idx === 0
                          ? "start"
                          : idx === pointCount - 1
                            ? "end"
                            : "middle"
                      }
                      className={
                        isFocused
                          ? "fill-zinc-900 text-[10px] font-semibold dark:fill-zinc-100"
                          : "fill-zinc-400 text-[10px] dark:fill-zinc-500"
                      }
                    >
                      {point.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-2 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span>
          {!hasNonZero
            ? emptyText
            : "Ketuk atau arahkan titik garis untuk detail"}
        </span>
        {isScrollable && <span>Geser grafik ke samping</span>}
      </div>
    </section>
  );
}
