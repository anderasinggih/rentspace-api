export function isPayOnPickupOrder(notes: string | null | undefined): boolean {
  if (!notes) {
    return false;
  }
  return /\b(bayar\s+(?:saat|pas)\s+(?:pengambilan|ambil)|bayar\s+di\s+tempat|cod)\b/i.test(
    notes
  );
}

export function getLocalDateAndHour(
  date: Date,
  timeZone = "Asia/Jakarta"
): { dateKey: string; hour: number } {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const rawHour = Number.parseInt(
    parts.find((p) => p.type === "hour")?.value ?? "0",
    10
  );
  const hour = rawHour === 24 ? 0 : rawHour;
  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
  };
}

export function shouldTriggerDailyRecap(input: {
  now: Date;
  recapHour: number;
  lastSentDateKey: string | null;
  timeZone?: string;
}): { shouldSend: boolean; todayDateKey: string } {
  const safeHour =
    Number.isInteger(input.recapHour) &&
    input.recapHour >= 0 &&
    input.recapHour <= 23
      ? input.recapHour
      : 21;
  const { dateKey, hour } = getLocalDateAndHour(
    input.now,
    input.timeZone ?? "Asia/Jakarta"
  );
  const alreadySent = input.lastSentDateKey?.trim() === dateKey;
  return {
    shouldSend: !alreadySent && hour >= safeHour,
    todayDateKey: dateKey,
  };
}

export function shouldAutoCancelPendingOrder(input: {
  createdAt: Date;
  now: Date;
  timeoutHours: number;
  paidAmount: number;
  notes: string | null;
}): boolean {
  if (!Number.isInteger(input.timeoutHours) || input.timeoutHours <= 0) {
    return false;
  }
  if (input.paidAmount > 0) {
    return false;
  }
  if (isPayOnPickupOrder(input.notes)) {
    return false;
  }
  const elapsedMs = input.now.getTime() - input.createdAt.getTime();
  return elapsedMs >= input.timeoutHours * 3_600_000;
}
