import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";

export interface SettingDefinition {
  settingKey: string;
  settingGroup: string;
  label: string;
  valueType: "string" | "number" | "boolean" | "json" | "secret";
  isEncrypted: boolean;
}

export const SETTING_CATALOG: SettingDefinition[] = [
  {
    settingKey: "business_name",
    settingGroup: "general",
    label: "Nama Usaha",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "business_tagline",
    settingGroup: "general",
    label: "Tagline Usaha",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "city_name",
    settingGroup: "general",
    label: "Kota Operasional",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "business_address",
    settingGroup: "general",
    label: "Alamat Utama",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "business_phone",
    settingGroup: "general",
    label: "Nomor WhatsApp Admin (08...)",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "timezone",
    settingGroup: "general",
    label: "Zona Waktu",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "late_tolerance_minutes",
    settingGroup: "rental_rules",
    label: "Toleransi Keterlambatan (Menit)",
    valueType: "number",
    isEncrypted: false,
  },
  {
    settingKey: "late_fee_per_hour",
    settingGroup: "rental_rules",
    label: "Denda Keterlambatan per Jam (Rp)",
    valueType: "number",
    isEncrypted: false,
  },
  {
    settingKey: "terms_conditions",
    settingGroup: "rental_rules",
    label: "Syarat & Ketentuan Sewa",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "is_reminder_active",
    settingGroup: "reminder",
    label: "Aktifkan Pengingat Pengembalian (1/0)",
    valueType: "boolean",
    isEncrypted: false,
  },
  {
    settingKey: "reminder_hours_before",
    settingGroup: "reminder",
    label: "Kirim Pengingat Sebelum Selesai (Jam)",
    valueType: "number",
    isEncrypted: false,
  },
  {
    settingKey: "is_overdue_active",
    settingGroup: "reminder",
    label: "Aktifkan Pengingat Keterlambatan (1/0)",
    valueType: "boolean",
    isEncrypted: false,
  },
  {
    settingKey: "booking_code_prefix",
    settingGroup: "transaction",
    label: "Prefix Kode Booking",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "invoice_number_prefix",
    settingGroup: "transaction",
    label: "Prefix Nomor Invoice",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "gemini_model",
    settingGroup: "ai",
    label: "Nama Model Gemini AI (Input Manual)",
    valueType: "string",
    isEncrypted: false,
  },
  {
    settingKey: "default_theme",
    settingGroup: "appearance",
    label: "Tema Default (dark / light)",
    valueType: "string",
    isEncrypted: false,
  },
];

export interface SettingItemView {
  settingKey: string;
  settingGroup: string;
  label: string;
  valueType: "string" | "number" | "boolean" | "json" | "secret";
  isEncrypted: boolean;
  value: string;
  isConfigured: boolean;
  updatedAt: string | null;
}

export async function listSettingsWithCatalog(): Promise<SettingItemView[]> {
  const rows = await db.select().from(appSettings);
  const byKey = new Map(rows.map((row) => [row.settingKey, row]));

  const catalogKeys = new Set(SETTING_CATALOG.map((item) => item.settingKey));
  const result: SettingItemView[] = SETTING_CATALOG.map((def) => {
    const existing = byKey.get(def.settingKey);
    if (!existing) {
      return {
        ...def,
        value: "",
        isConfigured: false,
        updatedAt: null,
      };
    }
    return {
      ...def,
      value: def.isEncrypted ? "" : existing.value,
      isConfigured: existing.value.length > 0,
      updatedAt: existing.updatedAt.toISOString(),
    };
  });

  for (const row of rows) {
    if (!catalogKeys.has(row.settingKey)) {
      result.push({
        settingKey: row.settingKey,
        settingGroup: row.settingGroup,
        label: row.label,
        valueType: row.valueType,
        isEncrypted: row.isEncrypted,
        value: row.isEncrypted ? "" : row.value,
        isConfigured: row.value.length > 0,
        updatedAt: row.updatedAt.toISOString(),
      });
    }
  }

  return result;
}

export async function getRequiredSetting(settingKey: string): Promise<string> {
  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.settingKey, settingKey))
    .limit(1);

  if (!row || row.value.trim().length === 0) {
    throw new Error(`Pengaturan "${settingKey}" belum dikonfigurasi di database.`);
  }

  return row.isEncrypted ? decryptSecret(row.value) : row.value;
}

export async function upsertSetting(input: {
  settingKey: string;
  settingGroup: string;
  label: string;
  value: string;
  valueType: "string" | "number" | "boolean" | "json" | "secret";
  isEncrypted: boolean;
}): Promise<void> {
  const trimmed = input.value.trim();
  if (trimmed.length === 0) {
    throw new Error(`Nilai untuk "${input.label}" tidak boleh kosong.`);
  }

  const storedValue = input.isEncrypted ? encryptSecret(trimmed) : trimmed;
  const now = new Date();

  const [existing] = await db
    .select({ id: appSettings.id })
    .from(appSettings)
    .where(eq(appSettings.settingKey, input.settingKey))
    .limit(1);

  if (existing) {
    await db
      .update(appSettings)
      .set({
        settingGroup: input.settingGroup,
        label: input.label,
        value: storedValue,
        valueType: input.valueType,
        isEncrypted: input.isEncrypted,
        updatedAt: now,
      })
      .where(eq(appSettings.id, existing.id));
    return;
  }

  await db.insert(appSettings).values({
    settingKey: input.settingKey,
    settingGroup: input.settingGroup,
    label: input.label,
    value: storedValue,
    valueType: input.valueType,
    isEncrypted: input.isEncrypted,
    updatedAt: now,
  });
}
