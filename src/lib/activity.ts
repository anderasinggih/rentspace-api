import type { CrmStatusTone } from "./crm-level";

export type ActivityActorType = "admin" | "ai" | "system";

export type ActivityModule =
  | "orders"
  | "customers"
  | "units"
  | "promos"
  | "finance"
  | "attendance"
  | "chat"
  | "ai"
  | "settings"
  | "access"
  | "auth";

export interface ActivityChangeItem {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface ActivityFeedItem {
  id: number;
  actorType: ActivityActorType;
  actorUserId: number | null;
  actorName: string;
  module: ActivityModule;
  action: string;
  entityType: string | null;
  entityId: string | null;
  entityLabel: string | null;
  entityHref: string | null;
  summary: string;
  changes: ActivityChangeItem[];
  createdAt: string;
}

export interface ActivityModuleMeta {
  code: ActivityModule;
  label: string;
  tone: CrmStatusTone;
}

export const ACTIVITY_MODULES: ActivityModuleMeta[] = [
  { code: "orders", label: "Transaksi", tone: "blue" },
  { code: "customers", label: "CRM Penyewa", tone: "emerald" },
  { code: "units", label: "Unit & Cabang", tone: "violet" },
  { code: "promos", label: "Promo", tone: "amber" },
  { code: "finance", label: "Keuangan", tone: "emerald" },
  { code: "attendance", label: "Absensi", tone: "blue" },
  { code: "chat", label: "Live Chat WA", tone: "blue" },
  { code: "ai", label: "Gemini AI", tone: "violet" },
  { code: "settings", label: "Pengaturan", tone: "zinc" },
  { code: "access", label: "Role & Akun", tone: "amber" },
  { code: "auth", label: "Sesi Masuk", tone: "zinc" },
];

const MODULE_META_MAP = new Map<string, ActivityModuleMeta>(
  ACTIVITY_MODULES.map((item) => [item.code, item])
);

const SENSITIVE_FIELD_PATTERN = /(password|secret|token|apikey|encrypted|hash)/i;

export function getActivityModuleMeta(module: string): ActivityModuleMeta {
  return (
    MODULE_META_MAP.get(module) ?? {
      code: "settings",
      label: module,
      tone: "zinc",
    }
  );
}

export function formatActivityValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "-";
  }
  if (typeof value === "boolean") {
    return value ? "Aktif" : "Nonaktif";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "-";
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "-" : value.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) {
      return "-";
    }
    return trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "-";
    }
    const joined = value.map((item) => formatActivityValue(item)).join(", ");
    return joined.length > 140 ? `${joined.slice(0, 137)}...` : joined;
  }
  try {
    const serialized = JSON.stringify(value);
    return serialized.length > 140
      ? `${serialized.slice(0, 137)}...`
      : serialized;
  } catch {
    return "-";
  }
}

export function computeFieldChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fieldLabels: Record<string, string>
): ActivityChangeItem[] {
  const changes: ActivityChangeItem[] = [];
  for (const [field, label] of Object.entries(fieldLabels)) {
    if (SENSITIVE_FIELD_PATTERN.test(field)) {
      continue;
    }
    const prevVal = formatActivityValue(before[field]);
    const nextVal = formatActivityValue(after[field]);
    if (prevVal === nextVal) {
      continue;
    }
    changes.push({
      field,
      label,
      before: prevVal,
      after: nextVal,
    });
  }
  return changes;
}

export function parseActivityChangesJson(
  raw: string | null | undefined
): ActivityChangeItem[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    const result: ActivityChangeItem[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const obj = item as Record<string, unknown>;
      const field = typeof obj.field === "string" ? obj.field : "";
      const label = typeof obj.label === "string" ? obj.label : field;
      if (!label || SENSITIVE_FIELD_PATTERN.test(field)) {
        continue;
      }
      result.push({
        field: field || label,
        label,
        before: formatActivityValue(obj.before),
        after: formatActivityValue(obj.after),
      });
    }
    return result;
  } catch {
    return [];
  }
}

function getLocalDateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function groupActivitiesByDate(
  items: readonly ActivityFeedItem[],
  timeZone = "Asia/Jakarta",
  now: Date = new Date()
): Array<{
  dateKey: string;
  dateLabel: string;
  items: ActivityFeedItem[];
}> {
  const todayKey = getLocalDateKey(now, timeZone);
  const yesterdayKey = getLocalDateKey(
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
    timeZone
  );
  const labelFmt = new Intl.DateTimeFormat("id-ID", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const groups = new Map<
    string,
    { dateKey: string; dateLabel: string; items: ActivityFeedItem[] }
  >();

  for (const item of items) {
    const dt = new Date(item.createdAt);
    const key = Number.isNaN(dt.getTime())
      ? "unknown"
      : getLocalDateKey(dt, timeZone);

    let group = groups.get(key);
    if (!group) {
      let dateLabel = "Tanggal Tidak Diketahui";
      if (key === todayKey) {
        dateLabel = "Hari Ini";
      } else if (key === yesterdayKey) {
        dateLabel = "Kemarin";
      } else if (!Number.isNaN(dt.getTime())) {
        dateLabel = labelFmt.format(dt);
      }
      group = { dateKey: key, dateLabel, items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }

  return Array.from(groups.values());
}
