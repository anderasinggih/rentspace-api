import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import { invalidateThemeCache } from "./theme";

const SETTING_CACHE_TTL_MS = 30_000;
const settingValueCache = new Map<
  string,
  { value: string; expiresAt: number }
>();

export function invalidateSettingCache(settingKey?: string): void {
  if (settingKey) {
    settingValueCache.delete(settingKey);
  } else {
    settingValueCache.clear();
  }
}

export type SettingGroup =
  | "general"
  | "rental_rules"
  | "reminders"
  | "payments"
  | "ai";

export interface SettingDefinition {
  settingKey: string;
  settingGroup: SettingGroup;
  label: string;
  description: string;
  valueType: "string" | "number" | "boolean" | "json" | "secret";
  inputMode: "text" | "textarea" | "number" | "switch" | "select";
  options?: Array<{ value: string; label: string }>;
  isEncrypted: boolean;
}

export const SETTING_CATALOG: SettingDefinition[] = [
  {
    settingKey: "business_name",
    settingGroup: "general",
    label: "Nama Usaha",
    description: "Ditampilkan pada invoice, pesan WhatsApp, dan profil bisnis.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "business_tagline",
    settingGroup: "general",
    label: "Tagline Usaha",
    description: "Deskripsi singkat layanan rental HP Anda.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "city_name",
    settingGroup: "general",
    label: "Kota Operasional",
    description: "Kota utama cakupan layanan penyewaan.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "business_address",
    settingGroup: "general",
    label: "Alamat Utama",
    description: "Alamat kantor atau pusat pengambilan unit.",
    valueType: "string",
    inputMode: "textarea",
    isEncrypted: false,
  },
  {
    settingKey: "business_phone",
    settingGroup: "general",
    label: "Nomor WhatsApp Admin",
    description: "Wajib berformat 08... untuk kontak eskalasi dan header invoice.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "public_app_url",
    settingGroup: "general",
    label: "URL Publik Aplikasi (Link Invoice)",
    description:
      "Domain publik web Anda (mis. https://rentalplus.id) agar link invoice real-time otomatis disertakan di WhatsApp.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "timezone",
    settingGroup: "general",
    label: "Zona Waktu",
    description: "Acuan waktu jadwal kalender, invoice, dan pengingat otomatis.",
    valueType: "string",
    inputMode: "select",
    options: [
      { value: "Asia/Jakarta", label: "WIB (Asia/Jakarta)" },
      { value: "Asia/Makassar", label: "WITA (Asia/Makassar)" },
      { value: "Asia/Jayapura", label: "WIT (Asia/Jayapura)" },
    ],
    isEncrypted: false,
  },
  {
    settingKey: "greeting_morning",
    settingGroup: "general",
    label: "Sapaan Otomatis Pagi",
    description: "Dipakai bot AI saat menyapa penyewa pada pagi hari.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "greeting_day",
    settingGroup: "general",
    label: "Sapaan Otomatis Siang",
    description: "Dipakai bot AI saat menyapa penyewa pada siang hari.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "greeting_afternoon",
    settingGroup: "general",
    label: "Sapaan Otomatis Sore",
    description: "Dipakai bot AI saat menyapa penyewa pada sore hari.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "greeting_evening",
    settingGroup: "general",
    label: "Sapaan Otomatis Malam",
    description: "Dipakai bot AI saat menyapa penyewa pada malam hari.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "booking_code_prefix",
    settingGroup: "rental_rules",
    label: "Prefix Kode Booking & Invoice",
    description: "Awalan nomor tunggal untuk kode booking sekaligus nomor invoice.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "min_dp_percent",
    settingGroup: "rental_rules",
    label: "Minimal Uang Muka / DP (%)",
    description: "Persentase DP minimal yang disarankan saat konfirmasi pesanan.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "late_tolerance_minutes",
    settingGroup: "rental_rules",
    label: "Toleransi Keterlambatan (Menit)",
    description: "Batas waktu kelonggaran pengembalian sebelum denda dihitung.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "late_fee_per_hour",
    settingGroup: "rental_rules",
    label: "Denda Keterlambatan per Jam (Rp)",
    description: "Tarif denda otomatis untuk setiap jam melewati batas toleransi.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "terms_conditions",
    settingGroup: "rental_rules",
    label: "Syarat & Ketentuan Sewa",
    description: "Dicantumkan pada ringkasan pesanan dan invoice WhatsApp.",
    valueType: "string",
    inputMode: "textarea",
    isEncrypted: false,
  },
  {
    settingKey: "agreement_first_party_name",
    settingGroup: "rental_rules",
    label: "Nama Pihak Pertama (Surat Perjanjian)",
    description:
      "Nama pemilik atau penanggung jawab usaha yang tercantum di bawah tanda tangan Pihak Pertama pada PDF surat perjanjian.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "agreement_first_party_role",
    settingGroup: "rental_rules",
    label: "Jabatan Pihak Pertama (Opsional)",
    description:
      "Keterangan jabatan di bawah nama Pihak Pertama (mis. Pemilik / Pengelola).",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "agreement_clauses",
    settingGroup: "rental_rules",
    label: "Poin Surat Perjanjian Sewa (PDF)",
    description:
      "Satu poin per baris. Ditampilkan pada halaman tanda tangan penyewa dan dicetak ke PDF resmi surat perjanjian.",
    valueType: "string",
    inputMode: "textarea",
    isEncrypted: false,
  },
  {
    settingKey: "notification_group_jid",
    settingGroup: "reminders",
    label: "ID Grup Notifikasi WhatsApp",
    description:
      "Ketik !getid di grup WA admin lalu tempel ID grup (120363...@g.us) untuk notifikasi order & aktivitas.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "is_reminder_active",
    settingGroup: "reminders",
    label: "Aktifkan Pengingat Sebelum Selesai",
    description: "Kirim pesan WhatsApp otomatis menjelang jam pengembalian unit.",
    valueType: "boolean",
    inputMode: "switch",
    isEncrypted: false,
  },
  {
    settingKey: "reminder_hours_before",
    settingGroup: "reminders",
    label: "Kirim Pengingat Sebelum Selesai (Jam)",
    description: "Jarak waktu pengiriman pengingat sebelum masa sewa berakhir.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "reminder_template_before",
    settingGroup: "reminders",
    label: "Template Pesan Pengingat Kembali",
    description: "Variabel tersedia: {nama}, {kode}, {unit}, {selesai}.",
    valueType: "string",
    inputMode: "textarea",
    isEncrypted: false,
  },
  {
    settingKey: "is_overdue_active",
    settingGroup: "reminders",
    label: "Aktifkan Pengingat Keterlambatan",
    description: "Kirim notifikasi otomatis bila unit belum dikembalikan melewati jadwal.",
    valueType: "boolean",
    inputMode: "switch",
    isEncrypted: false,
  },
  {
    settingKey: "reminder_template_overdue",
    settingGroup: "reminders",
    label: "Template Pesan Keterlambatan",
    description: "Variabel tersedia: {nama}, {kode}, {unit}, {selesai}.",
    valueType: "string",
    inputMode: "textarea",
    isEncrypted: false,
  },
  {
    settingKey: "is_pickup_reminder_active",
    settingGroup: "reminders",
    label: "Aktifkan Pengingat Pengambilan Unit",
    description: "Kirim pengingat jadwal ambil unit beserta alamat cabang sebelum jadwal mulai.",
    valueType: "boolean",
    inputMode: "switch",
    isEncrypted: false,
  },
  {
    settingKey: "pickup_reminder_hours_before",
    settingGroup: "reminders",
    label: "Kirim Pengingat Ambil Sebelum Jadwal (Jam)",
    description: "Jarak waktu pengingat sebelum jadwal pengambilan dimulai.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "reminder_template_pickup",
    settingGroup: "reminders",
    label: "Template Pesan Pengingat Ambil Unit",
    description: "Variabel tersedia: {nama}, {kode}, {unit}, {cabang}, {mulai}, {alamat}.",
    valueType: "string",
    inputMode: "textarea",
    isEncrypted: false,
  },
  {
    settingKey: "is_daily_recap_active",
    settingGroup: "reminders",
    label: "Aktifkan Rekap Harian ke Grup WA",
    description: "Kirim ringkasan order, unit keluar, dan kas harian otomatis ke Grup Admin.",
    valueType: "boolean",
    inputMode: "switch",
    isEncrypted: false,
  },
  {
    settingKey: "daily_recap_hour",
    settingGroup: "reminders",
    label: "Jam Kirim Rekap Harian (0-23)",
    description: "Jam pengiriman rekap harian otomatis mengikuti zona waktu usaha.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "auto_cancel_unpaid_hours",
    settingGroup: "reminders",
    label: "Auto-Batal Pending Non-COD (Jam, 0 = Nonaktif)",
    description: "Jika > 0, order pending tanpa pembayaran & bukan bayar saat pengambilan dibatalkan otomatis setelah melewati batas jam.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "gemini_model",
    settingGroup: "ai",
    label: "Nama Model Gemini AI",
    description: "Ketik nama model Gemini secara manual, misalnya gemini-2.5-flash.",
    valueType: "string",
    inputMode: "text",
    isEncrypted: false,
  },
  {
    settingKey: "ai_auto_reply_enabled",
    settingGroup: "ai",
    label: "Aktifkan Balasan Otomatis AI WhatsApp",
    description: "Jika nonaktif, seluruh pesan masuk menunggu balasan manual admin.",
    valueType: "boolean",
    inputMode: "switch",
    isEncrypted: false,
  },
  {
    settingKey: "ai_human_takeover_minutes",
    settingGroup: "ai",
    label: "Jeda AI Saat Admin Ambil Alih (Menit)",
    description:
      "AI otomatis aktif kembali jika admin tidak mengirim pesan selama durasi ini (0 = tidak otomatis).",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
  {
    settingKey: "default_theme",
    settingGroup: "ai",
    label: "Tema Default Aplikasi",
    description: "Tampilan bawaan sebelum admin mengganti tema dari menu.",
    valueType: "string",
    inputMode: "select",
    options: [
      { value: "dark", label: "Mode Gelap (Default)" },
      { value: "light", label: "Mode Terang" },
    ],
    isEncrypted: false,
  },
  {
    settingKey: "ocr_auto_validate_payment",
    settingGroup: "payments",
    label: "Auto-Validasi Pembayaran Jika 4 Field OCR Cocok",
    description:
      "Jika aktif, bukti transfer dengan ID transaksi unik, nominal pas, tanggal baru, dan merchant cocok langsung otomatis divalidasi.",
    valueType: "boolean",
    inputMode: "switch",
    isEncrypted: false,
  },
  {
    settingKey: "ocr_auto_validate_max_amount",
    settingGroup: "payments",
    label: "Batas Maksimal Auto-Validasi OCR (Rp)",
    description:
      "Transaksi di atas nominal ini tetap ditahan untuk verifikasi manual Admin (/validate). Isi 0 untuk tanpa batas.",
    valueType: "number",
    inputMode: "number",
    isEncrypted: false,
  },
];

export interface SettingItemView extends SettingDefinition {
  value: string;
  isConfigured: boolean;
  updatedAt: string | null;
}

export async function listSettingsByGroup(
  group: SettingGroup
): Promise<SettingItemView[]> {
  const rows = await db.select().from(appSettings);
  const byKey = new Map(rows.map((row) => [row.settingKey, row]));

  return SETTING_CATALOG.filter((def) => def.settingGroup === group).map(
    (def) => {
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
    }
  );
}

export async function listSettingsWithCatalog(): Promise<SettingItemView[]> {
  const rows = await db.select().from(appSettings);
  const byKey = new Map(rows.map((row) => [row.settingKey, row]));

  return SETTING_CATALOG.map((def) => {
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
}

export async function getRequiredSetting(settingKey: string): Promise<string> {
  const now = Date.now();
  const cached = settingValueCache.get(settingKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.settingKey, settingKey))
    .limit(1);

  if (!row || row.value.trim().length === 0) {
    throw new Error(`Pengaturan "${settingKey}" belum dikonfigurasi di database.`);
  }

  const resolved = row.isEncrypted ? decryptSecret(row.value) : row.value;
  settingValueCache.set(settingKey, {
    value: resolved,
    expiresAt: now + SETTING_CACHE_TTL_MS,
  });
  return resolved;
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
  } else {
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

  settingValueCache.delete(input.settingKey);
  if (input.settingKey === "default_theme") {
    invalidateThemeCache();
  }
}
