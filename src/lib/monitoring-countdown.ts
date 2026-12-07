export type MonitoringGroupKey = "return" | "pickup";

export type MonitoringUrgency = "overdue" | "urgent" | "normal";

export interface MonitoringCountdownResult {
  group: MonitoringGroupKey;
  targetAt: Date;
  diffMs: number;
  isOverdue: boolean;
  urgency: MonitoringUrgency;
  durationText: string;
  badgeText: string;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MONTH_MS = 30 * DAY_MS;
const URGENT_THRESHOLD_MS = 2 * HOUR_MS;

export function formatCompactDurationId(absMs: number): string {
  const safeMs = Math.max(0, Math.floor(absMs));
  if (safeMs < MINUTE_MS) {
    return "<1m";
  }

  let remaining = safeMs;
  const months = Math.floor(remaining / MONTH_MS);
  remaining -= months * MONTH_MS;

  const days = Math.floor(remaining / DAY_MS);
  remaining -= days * DAY_MS;

  const hours = Math.floor(remaining / HOUR_MS);
  remaining -= hours * HOUR_MS;

  const minutes = Math.floor(remaining / MINUTE_MS);

  const parts: string[] = [];
  if (months > 0) {
    parts.push(`${months}b`);
  }
  if (days > 0) {
    parts.push(`${days}h`);
  }
  if (hours > 0) {
    parts.push(`${hours}j`);
  }
  if (minutes > 0) {
    parts.push(`${minutes}m`);
  }

  return parts.length > 0 ? parts.join(" ") : "<1m";
}

export function evaluateOrderMonitoringCountdown(
  order: {
    status: { code: string };
    startAt: string | Date;
    endAt: string | Date;
  },
  nowMs: number
): MonitoringCountdownResult {
  const group: MonitoringGroupKey =
    order.status.code === "rent" ? "return" : "pickup";
  const targetAt =
    group === "return" ? new Date(order.endAt) : new Date(order.startAt);
  const diffMs = targetAt.getTime() - nowMs;
  const isOverdue = diffMs < 0;
  const urgency: MonitoringUrgency = isOverdue
    ? "overdue"
    : diffMs <= URGENT_THRESHOLD_MS
      ? "urgent"
      : "normal";
  const durationText = formatCompactDurationId(Math.abs(diffMs));

  const badgeText =
    group === "return"
      ? isOverdue
        ? `Telat ${durationText}`
        : `Kembali ${durationText}`
      : isOverdue
        ? `Lewat ${durationText}`
        : `Ambil ${durationText}`;

  return {
    group,
    targetAt,
    diffMs,
    isOverdue,
    urgency,
    durationText,
    badgeText,
  };
}

export function groupAndSortMonitoringOrders<
  T extends {
    id: number;
    status: { code: string; isFinal?: boolean };
    startAt: string | Date;
    endAt: string | Date;
  },
>(
  orders: readonly T[],
  nowMs: number
): {
  returns: Array<{ order: T; countdown: MonitoringCountdownResult }>;
  pickups: Array<{ order: T; countdown: MonitoringCountdownResult }>;
  overdueCount: number;
} {
  const returns: Array<{ order: T; countdown: MonitoringCountdownResult }> = [];
  const pickups: Array<{ order: T; countdown: MonitoringCountdownResult }> = [];
  let overdueCount = 0;

  for (const order of orders) {
    if (
      order.status.isFinal ||
      order.status.code === "completed" ||
      order.status.code === "cancel"
    ) {
      continue;
    }

    const countdown = evaluateOrderMonitoringCountdown(order, nowMs);
    if (countdown.isOverdue) {
      overdueCount += 1;
    }

    if (countdown.group === "return") {
      returns.push({ order, countdown });
    } else {
      pickups.push({ order, countdown });
    }
  }

  returns.sort((a, b) => a.countdown.diffMs - b.countdown.diffMs);
  pickups.sort((a, b) => a.countdown.diffMs - b.countdown.diffMs);

  return { returns, pickups, overdueCount };
}
