import type { CrmStatusTone } from "./crm-level";

export type CommunicationStyle = "santai" | "ringkas" | "formal" | "detail";

export interface RentalPurposeItem {
  id: number;
  code: string;
  label: string;
  colorTone: CrmStatusTone;
  aiHint: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface DefaultRentalPurposeSeed {
  code: string;
  label: string;
  colorTone: CrmStatusTone;
  aiHint: string;
  sortOrder: number;
}

export const COMMUNICATION_STYLE_OPTIONS: Array<{
  value: CommunicationStyle;
  label: string;
  description: string;
}> = [
  {
    value: "santai",
    label: "Santai & Akrab",
    description: "Ramah, kasual, hangat ala obrolan WhatsApp sehari-hari.",
  },
  {
    value: "ringkas",
    label: "Ringkas & To The Point",
    description: "Cepat, padat, langsung inti harga dan jadwal tanpa basa-basi.",
  },
  {
    value: "formal",
    label: "Formal & Rapi",
    description: "Bahasa sopan terstruktur, cocok untuk korporat atau instansi.",
  },
  {
    value: "detail",
    label: "Detail & Informatif",
    description: "Menjelaskan spesifikasi kamera, baterai, dan syarat dengan lengkap.",
  },
];

const VALID_STYLES = new Set<string>(
  COMMUNICATION_STYLE_OPTIONS.map((item) => item.value)
);

export const DEFAULT_RENTAL_PURPOSES: DefaultRentalPurposeSeed[] = [
  {
    code: "konser",
    label: "Konser / Festival",
    colorTone: "violet",
    aiHint:
      "Cocok untuk nonton konser, festival musik, fancam. Rekomendasikan seri Pro/Ultra dengan zoom tajam & baterai awet, ingatkan booking lebih awal karena stok cepat penuh saat tanggal konser.",
    sortOrder: 1,
  },
  {
    code: "konten",
    label: "Konten / Foto-Video",
    colorTone: "blue",
    aiHint:
      "Cocok untuk Reels, TikTok, YouTube, foto produk, review cafe. Soroti stabilisasi video, kamera jernih, dan kapasitas penyimpanan lega.",
    sortOrder: 2,
  },
  {
    code: "liburan",
    label: "Liburan / Travel",
    colorTone: "emerald",
    aiHint:
      "Cocok untuk wisata, staycation, mudik, jalan-jalan. Soroti paket multi-hari yang lebih hemat dan kepraktisan kamera siap pakai.",
    sortOrder: 3,
  },
  {
    code: "event",
    label: "Event / Panitia",
    colorTone: "amber",
    aiHint:
      "Cocok untuk panitia acara kampus, seminar, bazar, dokumentasi tim. Tawarkan fleksibilitas sewa lebih dari 1 unit atau paket durasi penuh.",
    sortOrder: 4,
  },
  {
    code: "backup_kerja",
    label: "Backup / Kerja Harian",
    colorTone: "zinc",
    aiHint:
      "Cocok saat HP pribadi servis/rusak atau butuh HP kedua untuk kerja. Fokus pada proses cepat, unit siap pakai, dan opsi perpanjangan mudah.",
    sortOrder: 5,
  },
  {
    code: "wisuda",
    label: "Wisuda / Acara Keluarga",
    colorTone: "emerald",
    aiHint:
      "Cocok untuk wisuda, lamaran, kumpul keluarga, foto potret. Soroti hasil foto portrait natural & warna tajam.",
    sortOrder: 6,
  },
  {
    code: "wedding",
    label: "Wedding / Prewed",
    colorTone: "violet",
    aiHint:
      "Cocok untuk dokumentasi pernikahan, bridesmaid, BTS wedding. Soroti kualitas low-light & video sinematik.",
    sortOrder: 7,
  },
  {
    code: "lainnya",
    label: "Lainnya",
    colorTone: "zinc",
    aiHint: "Kebutuhan umum lain di luar kategori utama.",
    sortOrder: 8,
  },
];

export function assertRentalPurposeCode(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new Error("Kode tujuan sewa wajib diisi.");
  }
  const normalized = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,40}$/.test(normalized)) {
    throw new Error(
      "Kode tujuan sewa hanya boleh huruf kecil, angka, underscore, atau strip (2-40 karakter)."
    );
  }
  return normalized;
}

export function assertCommunicationStyle(
  raw: unknown
): CommunicationStyle | null {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  if (typeof raw !== "string") {
    throw new Error("Gaya komunikasi tidak valid.");
  }
  const normalized = raw.trim().toLowerCase();
  if (!VALID_STYLES.has(normalized)) {
    throw new Error(
      "Gaya komunikasi harus salah satu dari: santai, ringkas, formal, detail."
    );
  }
  return normalized as CommunicationStyle;
}

export function matchRentalPurposeCode(
  input: string | null | undefined,
  purposes: ReadonlyArray<{ code: string; label: string; isActive?: boolean }>
): string | null {
  if (!input) {
    return null;
  }
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) {
    return null;
  }

  const exactCode = purposes.find(
    (p) => p.isActive !== false && p.code.toLowerCase() === cleaned
  );
  if (exactCode) {
    return exactCode.code;
  }

  const exactLabel = purposes.find(
    (p) => p.isActive !== false && p.label.toLowerCase() === cleaned
  );
  if (exactLabel) {
    return exactLabel.code;
  }

  const partial = purposes.find(
    (p) =>
      p.isActive !== false &&
      (p.label.toLowerCase().includes(cleaned) ||
        cleaned.includes(p.code.toLowerCase()))
  );
  return partial ? partial.code : null;
}

export function computePrimaryPurposeCode(
  orders: ReadonlyArray<{
    rentalPurposeCode: string | null;
    createdAt: Date | string;
    isCancelled?: boolean;
  }>
): string | null {
  const counts = new Map<string, { count: number; latestMs: number }>();
  for (const order of orders) {
    if (order.isCancelled || !order.rentalPurposeCode) {
      continue;
    }
    const ms = new Date(order.createdAt).getTime();
    const prev = counts.get(order.rentalPurposeCode);
    if (!prev) {
      counts.set(order.rentalPurposeCode, { count: 1, latestMs: ms });
    } else {
      counts.set(order.rentalPurposeCode, {
        count: prev.count + 1,
        latestMs: Math.max(prev.latestMs, ms),
      });
    }
  }

  let bestCode: string | null = null;
  let bestCount = 0;
  let bestLatest = -1;
  for (const [code, stats] of counts.entries()) {
    if (
      stats.count > bestCount ||
      (stats.count === bestCount && stats.latestMs > bestLatest)
    ) {
      bestCode = code;
      bestCount = stats.count;
      bestLatest = stats.latestMs;
    }
  }
  return bestCode;
}

export interface PurposeAnalyticsRow {
  code: string;
  label: string;
  colorTone: CrmStatusTone;
  orderCount: number;
  revenue: number;
  sharePercent: number;
  topModelName: string | null;
}

export function aggregatePurposeAnalytics(
  entries: ReadonlyArray<{
    purposeCode: string | null;
    revenue: number;
    modelNames: readonly string[];
  }>,
  purposeCatalog: ReadonlyArray<{
    code: string;
    label: string;
    colorTone: CrmStatusTone;
  }>
): {
  totalTaggedOrders: number;
  totalUntaggedOrders: number;
  totalRevenue: number;
  rows: PurposeAnalyticsRow[];
} {
  const catalogByCode = new Map(purposeCatalog.map((p) => [p.code, p]));
  const bucketMap = new Map<
    string,
    {
      code: string;
      label: string;
      colorTone: CrmStatusTone;
      orderCount: number;
      revenue: number;
      modelCounts: Map<string, number>;
    }
  >();

  let totalTaggedOrders = 0;
  let totalUntaggedOrders = 0;
  let totalRevenue = 0;

  for (const entry of entries) {
    const rev = Math.max(0, Math.round(entry.revenue));
    totalRevenue += rev;

    const code = entry.purposeCode ?? "__untagged__";
    if (entry.purposeCode) {
      totalTaggedOrders += 1;
    } else {
      totalUntaggedOrders += 1;
    }

    const meta =
      code === "__untagged__"
        ? {
            code: "__untagged__",
            label: "Belum Dikategorikan",
            colorTone: "zinc" as CrmStatusTone,
          }
        : catalogByCode.get(code) ?? {
            code,
            label: code,
            colorTone: "zinc" as CrmStatusTone,
          };

    let bucket = bucketMap.get(meta.code);
    if (!bucket) {
      bucket = {
        code: meta.code,
        label: meta.label,
        colorTone: meta.colorTone,
        orderCount: 0,
        revenue: 0,
        modelCounts: new Map<string, number>(),
      };
      bucketMap.set(meta.code, bucket);
    }

    bucket.orderCount += 1;
    bucket.revenue += rev;
    for (const modelName of entry.modelNames) {
      const trimmed = modelName.trim();
      if (!trimmed) {
        continue;
      }
      bucket.modelCounts.set(
        trimmed,
        (bucket.modelCounts.get(trimmed) ?? 0) + 1
      );
    }
  }

  const totalOrders = totalTaggedOrders + totalUntaggedOrders;
  const rows: PurposeAnalyticsRow[] = Array.from(bucketMap.values())
    .map((bucket) => {
      let topModelName: string | null = null;
      let topModelCount = 0;
      for (const [modelName, count] of bucket.modelCounts.entries()) {
        if (count > topModelCount) {
          topModelCount = count;
          topModelName = modelName;
        }
      }

      const shareBase =
        totalRevenue > 0
          ? (bucket.revenue / totalRevenue) * 100
          : totalOrders > 0
            ? (bucket.orderCount / totalOrders) * 100
            : 0;

      return {
        code: bucket.code,
        label: bucket.label,
        colorTone: bucket.colorTone,
        orderCount: bucket.orderCount,
        revenue: bucket.revenue,
        sharePercent: Math.round(shareBase * 10) / 10,
        topModelName,
      };
    })
    .sort((a, b) => {
      if (a.code === "__untagged__" && b.code !== "__untagged__") {
        return 1;
      }
      if (b.code === "__untagged__" && a.code !== "__untagged__") {
        return -1;
      }
      if (b.revenue !== a.revenue) {
        return b.revenue - a.revenue;
      }
      return b.orderCount - a.orderCount;
    });

  return {
    totalTaggedOrders,
    totalUntaggedOrders,
    totalRevenue,
    rows,
  };
}
