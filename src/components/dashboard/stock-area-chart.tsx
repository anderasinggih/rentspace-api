"use client";

import { useId, useMemo, useRef, useState } from "react";
import { computeDeltaPercent } from "@/lib/dashboard-metrics";

interface StockAreaChartProps {
  title: string;
  categories: string[];
  values: number[];
  prevValues: number[];
  overallDelta: number | null;
  valuePrefix?: string;
  valueSuffix?: string;
  formatValue: (value: number) => string;
}

const CHART_W = 560;
const CHART_H = 190;
const PAD_X = 6;
const PAD_TOP = 14;
const PAD_BOTTOM = 10;

function buildSmoothLinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) {
    return "";
  }
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export function StockAreaChart({
  title,
  categories,
  values,
  prevValues,
  overallDelta,
  valuePrefix,
  valueSuffix,
  formatValue,
}: StockAreaChartProps) {
  const gradientId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const count = values.length;
  const activeIndex = hoverIdx !== null && hoverIdx < count ? hoverIdx : null;

  const displayValue =
    activeIndex !== null
      ? (values[activeIndex] ?? 0)
      : count > 0
        ? (values[count - 1] ?? 0)
        : 0;

  const displayDelta = useMemo(() => {
    if (activeIndex === null) {
      return overallDelta;
    }
    const curr = values[activeIndex] ?? 0;
    const prev = prevValues[activeIndex] ?? 0;
    return computeDeltaPercent(curr, prev);
  }, [activeIndex, overallDelta, values, prevValues]);

  const isNegative = displayValue < 0 || (displayDelta !== null && displayDelta < 0);

  const geometry = useMemo(() => {
    if (count === 0) {
      return {
        coords: [] as Array<{ x: number; y: number }>,
        linePath: "",
        areaPath: "",
      };
    }

    const minRaw = Math.min(...values, 0);
    const maxRaw = Math.max(...values, 0);
    const range = maxRaw - minRaw;
    const minVal = range === 0 ? minRaw - 1 : minRaw;
    const maxVal = range === 0 ? maxRaw + 1 : maxRaw;
    const span = maxVal - minVal;

    const usableW = CHART_W - PAD_X * 2;
    const usableH = CHART_H - PAD_TOP - PAD_BOTTOM;
    const bottomY = CHART_H - PAD_BOTTOM;

    const coords = values.map((val, idx) => {
      const x =
        count === 1
          ? CHART_W / 2
          : PAD_X + (idx / (count - 1)) * usableW;
      const ratio = (val - minVal) / span;
      const y = bottomY - ratio * usableH;
      return { x, y };
    });

    const linePath = buildSmoothLinePath(coords);
    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaPath =
      linePath && first && last
        ? `${linePath} L ${last.x.toFixed(2)} ${bottomY.toFixed(2)} L ${first.x.toFixed(2)} ${bottomY.toFixed(2)} Z`
        : "";

    return { coords, linePath, areaPath };
  }, [values, count]);

  function updateIndexFromClientX(clientX: number) {
    const svg = svgRef.current;
    if (!svg || count === 0) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const relX = ((clientX - rect.left) / rect.width) * CHART_W;
    const usableW = CHART_W - PAD_X * 2;
    const t = Math.max(0, Math.min(1, (relX - PAD_X) / usableW));
    const idx = Math.round(t * Math.max(0, count - 1));
    setHoverIdx(idx);
  }

  const hoveredPoint =
    activeIndex !== null ? geometry.coords[activeIndex] ?? null : null;
  const hoveredLabel =
    activeIndex !== null ? categories[activeIndex] ?? null : null;

  const gridLines = [0.22, 0.52, 0.82].map(
    (ratio) => PAD_TOP + ratio * (CHART_H - PAD_TOP - PAD_BOTTOM)
  );

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
          <span
            className={
              isNegative
                ? "text-xl font-bold tracking-tight text-red-600 dark:text-red-400"
                : "text-xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400"
            }
          >
            {valuePrefix ? `${valuePrefix} ` : ""}
            {formatValue(displayValue)}
            {valueSuffix ? ` ${valueSuffix}` : ""}
          </span>
          {displayDelta !== null && (
            <span
              className={
                displayDelta < 0
                  ? "text-xs font-semibold text-red-600 dark:text-red-400"
                  : "text-xs font-semibold text-emerald-600 dark:text-emerald-400"
              }
            >
              {displayDelta >= 0 ? "+" : ""}
              {displayDelta.toFixed(1)}%
            </span>
          )}
        </div>

        {hoveredLabel && (
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {hoveredLabel}
          </span>
        )}
      </div>

      <div className="h-[200px] w-full">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={title}
          onPointerMove={(e) => updateIndexFromClientX(e.clientX)}
          onPointerDown={(e) => updateIndexFromClientX(e.clientX)}
          onPointerLeave={() => setHoverIdx(null)}
          onPointerUp={() => setHoverIdx(null)}
          onPointerCancel={() => setHoverIdx(null)}
          className="h-full w-full cursor-crosshair select-none touch-pan-y"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isNegative ? "#ef4444" : "#10b981"}
                stopOpacity="0.22"
              />
              <stop
                offset="96%"
                stopColor={isNegative ? "#ef4444" : "#10b981"}
                stopOpacity="0.01"
              />
            </linearGradient>
          </defs>

          {gridLines.map((y, idx) => (
            <line
              key={idx}
              x1={PAD_X}
              y1={y}
              x2={CHART_W - PAD_X}
              y2={y}
              strokeDasharray="3 4"
              className="stroke-zinc-200 dark:stroke-zinc-800"
              strokeWidth={1}
            />
          ))}

          {geometry.areaPath && (
            <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
          )}

          {geometry.linePath && (
            <path
              d={geometry.linePath}
              fill="none"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={
                isNegative ? "stroke-red-500" : "stroke-emerald-500"
              }
            />
          )}

          {hoveredPoint && (
            <>
              <line
                x1={hoveredPoint.x}
                y1={PAD_TOP}
                x2={hoveredPoint.x}
                y2={CHART_H - PAD_BOTTOM}
                strokeDasharray="3 3"
                strokeWidth={1}
                className="stroke-zinc-400 dark:stroke-zinc-600"
              />
              <circle
                cx={hoveredPoint.x}
                cy={hoveredPoint.y}
                r={4.5}
                strokeWidth={2}
                className={
                  isNegative
                    ? "fill-white stroke-red-500 dark:fill-black"
                    : "fill-white stroke-emerald-500 dark:fill-black"
                }
              />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
