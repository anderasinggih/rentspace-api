export function parseTakeoverTimeoutMinutes(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(
      "Pengaturan durasi jeda AI ambil alih (ai_human_takeover_minutes) harus berupa angka bulat >= 0."
    );
  }
  const minutes = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(minutes) || minutes < 0) {
    throw new Error(
      "Pengaturan durasi jeda AI ambil alih (ai_human_takeover_minutes) tidak valid."
    );
  }
  return minutes;
}

export function computeTakeoverDeadline(
  now: Date,
  timeoutMinutes: number
): Date | null {
  if (!Number.isInteger(timeoutMinutes) || timeoutMinutes < 0) {
    throw new Error("Durasi timeout ambil alih harus bilangan bulat >= 0.");
  }
  if (timeoutMinutes === 0) {
    return null;
  }
  return new Date(now.getTime() + timeoutMinutes * 60 * 1000);
}

export function isHumanTakeoverExpired(
  mode: "ai_auto" | "human_takeover",
  humanTakeoverUntil: Date | null,
  now: Date
): boolean {
  return (
    mode === "human_takeover" &&
    humanTakeoverUntil !== null &&
    humanTakeoverUntil.getTime() <= now.getTime()
  );
}
