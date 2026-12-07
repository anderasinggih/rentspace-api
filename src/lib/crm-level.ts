export type CrmStatusTone =
  | "zinc"
  | "emerald"
  | "blue"
  | "amber"
  | "red"
  | "violet";

export interface CrmStatusItem {
  id: number;
  code: string;
  label: string;
  colorTone: CrmStatusTone;
  blocksBooking: boolean;
  isDefault: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface CrmLevelRule {
  id?: number;
  levelNumber: number;
  name: string;
  minSpent: number;
  maxSpent: number | null;
  isActive: boolean;
}

export interface CustomerLevelProgress {
  levelNumber: number | null;
  levelName: string;
  totalSpent: number;
  nextLevelNumber: number | null;
  nextLevelName: string | null;
  nextLevelMinSpent: number | null;
  remainingToNext: number;
  progressPercent: number;
}

export const CRM_STATUS_TONE_BADGE: Record<CrmStatusTone, string> = {
  zinc: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  emerald:
    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
};

const VALID_TONES = new Set<string>([
  "zinc",
  "emerald",
  "blue",
  "amber",
  "red",
  "violet",
]);

export function assertCrmStatusTone(raw: unknown): CrmStatusTone {
  if (typeof raw !== "string" || !VALID_TONES.has(raw.trim())) {
    throw new Error(
      "Warna status CRM tidak valid (pilih: zinc, emerald, blue, amber, red, violet)."
    );
  }
  return raw.trim() as CrmStatusTone;
}

export function assertCrmStatusCode(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new Error("Kode status CRM wajib diisi.");
  }
  const normalized = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,40}$/.test(normalized)) {
    throw new Error(
      "Kode status CRM hanya boleh huruf kecil, angka, underscore, atau strip (2-40 karakter)."
    );
  }
  return normalized;
}

export interface DefaultCrmStatusSeed {
  code: string;
  label: string;
  colorTone: CrmStatusTone;
  blocksBooking: boolean;
  isDefault: boolean;
  sortOrder: number;
}

export const DEFAULT_CRM_STATUSES: DefaultCrmStatusSeed[] = [
  {
    code: "new",
    label: "Baru",
    colorTone: "blue",
    blocksBooking: false,
    isDefault: false,
    sortOrder: 1,
  },
  {
    code: "active",
    label: "Aktif",
    colorTone: "zinc",
    blocksBooking: false,
    isDefault: true,
    sortOrder: 2,
  },
  {
    code: "repeat",
    label: "Langganan",
    colorTone: "emerald",
    blocksBooking: false,
    isDefault: false,
    sortOrder: 3,
  },
  {
    code: "vip",
    label: "VIP",
    colorTone: "amber",
    blocksBooking: false,
    isDefault: false,
    sortOrder: 4,
  },
  {
    code: "corporate",
    label: "Korporat / Event",
    colorTone: "violet",
    blocksBooking: false,
    isDefault: false,
    sortOrder: 5,
  },
  {
    code: "watch",
    label: "Perlu Pantau",
    colorTone: "amber",
    blocksBooking: false,
    isDefault: false,
    sortOrder: 6,
  },
  {
    code: "blacklisted",
    label: "Blacklist",
    colorTone: "red",
    blocksBooking: true,
    isDefault: false,
    sortOrder: 7,
  },
];

export function buildDefaultProgressiveCrmLevels(
  maxLevel = 100
): Array<Omit<CrmLevelRule, "id">> {
  if (!Number.isInteger(maxLevel) || maxLevel < 1 || maxLevel > 100) {
    throw new Error("Jumlah level CRM harus antara 1 sampai 100.");
  }

  const fixedAnchors: Array<{ minSpent: number; maxSpent: number }> = [
    { minSpent: 100_000, maxSpent: 500_000 },
    { minSpent: 500_000, maxSpent: 1_300_000 },
    { minSpent: 1_300_000, maxSpent: 2_000_000 },
    { minSpent: 2_000_000, maxSpent: 3_000_000 },
  ];

  const rows: Array<Omit<CrmLevelRule, "id">> = [];
  let cursor = 3_000_000;

  for (let level = 1; level <= maxLevel; level += 1) {
    if (level <= fixedAnchors.length) {
      const anchor = fixedAnchors[level - 1];
      rows.push({
        levelNumber: level,
        name: `Level ${level}`,
        minSpent: anchor.minSpent,
        maxSpent: level === maxLevel ? null : anchor.maxSpent,
        isActive: true,
      });
      cursor = anchor.maxSpent;
      continue;
    }

    const step =
      level <= 10
        ? 1_000_000
        : level <= 25
          ? 1_500_000
          : level <= 50
            ? 2_500_000
            : 5_000_000;

    const minSpent = cursor;
    const nextCursor = cursor + step;
    rows.push({
      levelNumber: level,
      name: `Level ${level}`,
      minSpent,
      maxSpent: level === maxLevel ? null : nextCursor,
      isActive: true,
    });
    cursor = nextCursor;
  }

  return rows;
}

export function validateCrmLevelRules(
  rules: Array<Omit<CrmLevelRule, "id">>
): Array<Omit<CrmLevelRule, "id">> {
  const seenNumbers = new Set<number>();
  const normalized = rules.map((item) => {
    if (
      !Number.isInteger(item.levelNumber) ||
      item.levelNumber < 1 ||
      item.levelNumber > 100
    ) {
      throw new Error("Nomor level CRM harus bilangan bulat 1 sampai 100.");
    }
    if (seenNumbers.has(item.levelNumber)) {
      throw new Error(`Nomor level ${item.levelNumber} duplikat.`);
    }
    seenNumbers.add(item.levelNumber);

    const name = item.name.trim();
    if (!name) {
      throw new Error(`Nama untuk Level ${item.levelNumber} wajib diisi.`);
    }
    if (!Number.isInteger(item.minSpent) || item.minSpent < 0) {
      throw new Error(
        `Minimal transaksi Level ${item.levelNumber} harus bilangan bulat >= 0.`
      );
    }
    if (
      item.maxSpent !== null &&
      (!Number.isInteger(item.maxSpent) || item.maxSpent <= item.minSpent)
    ) {
      throw new Error(
        `Maksimal transaksi Level ${item.levelNumber} harus lebih besar dari minimalnya.`
      );
    }
    return {
      levelNumber: item.levelNumber,
      name,
      minSpent: item.minSpent,
      maxSpent: item.maxSpent,
      isActive: Boolean(item.isActive),
    };
  });

  const activeSorted = normalized
    .filter((item) => item.isActive)
    .sort((a, b) => a.levelNumber - b.levelNumber);

  for (let i = 0; i < activeSorted.length; i += 1) {
    const curr = activeSorted[i];
    const next = activeSorted[i + 1];
    if (next) {
      if (curr.maxSpent === null) {
        throw new Error(
          `Level ${curr.levelNumber} tidak boleh tanpa batas maksimal karena masih ada Level ${next.levelNumber}.`
        );
      }
      if (curr.maxSpent > next.minSpent) {
        throw new Error(
          `Rentang Level ${curr.levelNumber} (maks ${curr.maxSpent}) bertabrakan dengan Level ${next.levelNumber} (min ${next.minSpent}).`
        );
      }
    }
  }

  return normalized.sort((a, b) => a.levelNumber - b.levelNumber);
}

export function resolveCustomerLevel(
  totalSpent: number,
  levels: readonly CrmLevelRule[]
): CustomerLevelProgress {
  const safeSpent = Math.max(0, Math.round(totalSpent));
  const active = levels
    .filter((item) => item.isActive)
    .slice()
    .sort((a, b) => a.levelNumber - b.levelNumber);

  if (active.length === 0) {
    return {
      levelNumber: null,
      levelName: "Belum Berlevel",
      totalSpent: safeSpent,
      nextLevelNumber: null,
      nextLevelName: null,
      nextLevelMinSpent: null,
      remainingToNext: 0,
      progressPercent: 0,
    };
  }

  const first = active[0];
  if (safeSpent < first.minSpent) {
    const progressPercent =
      first.minSpent > 0
        ? Math.min(99, Math.round((safeSpent / first.minSpent) * 100))
        : 0;
    return {
      levelNumber: null,
      levelName: "Belum Berlevel",
      totalSpent: safeSpent,
      nextLevelNumber: first.levelNumber,
      nextLevelName: first.name,
      nextLevelMinSpent: first.minSpent,
      remainingToNext: Math.max(0, first.minSpent - safeSpent),
      progressPercent,
    };
  }

  let matchedIndex = -1;
  for (let i = 0; i < active.length; i += 1) {
    const rule = active[i];
    const meetsMin = safeSpent >= rule.minSpent;
    const meetsMax = rule.maxSpent === null || safeSpent < rule.maxSpent;
    if (meetsMin && meetsMax) {
      matchedIndex = i;
      break;
    }
    if (meetsMin) {
      matchedIndex = i;
    }
  }

  const current = active[Math.max(0, matchedIndex)];
  const next = active[matchedIndex + 1] ?? null;

  if (!next) {
    return {
      levelNumber: current.levelNumber,
      levelName: current.name,
      totalSpent: safeSpent,
      nextLevelNumber: null,
      nextLevelName: null,
      nextLevelMinSpent: null,
      remainingToNext: 0,
      progressPercent: 100,
    };
  }

  const span = Math.max(1, next.minSpent - current.minSpent);
  const progressPercent = Math.max(
    0,
    Math.min(99, Math.round(((safeSpent - current.minSpent) / span) * 100))
  );

  return {
    levelNumber: current.levelNumber,
    levelName: current.name,
    totalSpent: safeSpent,
    nextLevelNumber: next.levelNumber,
    nextLevelName: next.name,
    nextLevelMinSpent: next.minSpent,
    remainingToNext: Math.max(0, next.minSpent - safeSpent),
    progressPercent,
  };
}
