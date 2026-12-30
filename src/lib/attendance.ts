export const DAY_NAMES_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export const DAY_ORDER_MON_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;

export type AttendanceStatus = "on_time" | "late" | "off_schedule" | "leave";

export function assertTimeHm(raw: unknown, label: string): string {
  if (typeof raw !== "string") {
    throw new Error(`${label} wajib berformat HH:mm.`);
  }
  const trimmed = raw.trim();
  const match = /^(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new Error(`${label} wajib berformat HH:mm.`);
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error(`${label} tidak valid.`);
  }
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function timeHmToMinutes(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

export function getLocalDateAndMinutes(
  date: Date,
  timeZone: string
): {
  workDate: string;
  monthKey: string;
  dayOfWeek: number;
  minutesOfDay: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "1970");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");

  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const workDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;

  return {
    workDate,
    monthKey,
    dayOfWeek,
    minutesOfDay: hour * 60 + minute,
  };
}

export function evaluateClockInStatus(input: {
  minutesOfDay: number;
  schedule: {
    startTime: string;
    isOff: boolean;
    toleranceMinutes: number;
  } | null;
}): { status: AttendanceStatus; lateMinutes: number } {
  if (!input.schedule || input.schedule.isOff) {
    return { status: "off_schedule", lateMinutes: 0 };
  }
  const scheduledStart = timeHmToMinutes(input.schedule.startTime);
  const diff = input.minutesOfDay - scheduledStart;
  if (diff > input.schedule.toleranceMinutes) {
    return { status: "late", lateMinutes: diff };
  }
  return { status: "on_time", lateMinutes: 0 };
}

export function computeWorkMinutes(
  clockInAt: Date | null,
  clockOutAt: Date | null
): number {
  if (!clockInAt || !clockOutAt) {
    return 0;
  }
  return Math.max(
    0,
    Math.round((clockOutAt.getTime() - clockInAt.getTime()) / 60_000)
  );
}

export function formatMinutesCompact(totalMinutes: number): string {
  if (totalMinutes <= 0) {
    return "0m";
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return `${mins}m`;
  }
  if (mins === 0) {
    return `${hours}j`;
  }
  return `${hours}j ${mins}m`;
}
