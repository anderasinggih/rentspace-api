const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 5_000;

interface RateEntry {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, RateEntry>();

function pruneExpired(now: number): void {
  if (attempts.size < MAX_TRACKED_KEYS) {
    return;
  }
  for (const [key, entry] of attempts.entries()) {
    if (entry.resetAt <= now) {
      attempts.delete(key);
    }
  }
  while (attempts.size >= MAX_TRACKED_KEYS) {
    const oldest = attempts.keys().next().value;
    if (!oldest) {
      break;
    }
    attempts.delete(oldest);
  }
}

export function assertLoginRateAllowed(key: string, now = Date.now()): void {
  const entry = attempts.get(key);
  if (!entry) {
    return;
  }
  if (entry.resetAt <= now) {
    attempts.delete(key);
    return;
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const waitMinutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60_000));
    throw new Error(
      `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitMinutes} menit.`
    );
  }
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  pruneExpired(now);
  const existing = attempts.get(key);
  if (!existing || existing.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  existing.count += 1;
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}
