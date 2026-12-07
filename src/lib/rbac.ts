export type PermissionKey =
  | "dashboard.view"
  | "monitoring.view"
  | "orders.view"
  | "orders.write"
  | "orders.process"
  | "chat.view"
  | "chat.reply"
  | "units.view"
  | "units.write"
  | "customers.view"
  | "customers.write"
  | "promos.view"
  | "promos.write"
  | "finance.view"
  | "finance.write"
  | "ai.view"
  | "ai.write"
  | "settings.view"
  | "settings.write"
  | "users.manage"
  | "roles.manage";

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
}

export interface PermissionGroupDefinition {
  id: string;
  label: string;
  permissions: PermissionDefinition[];
}

export const PERMISSION_GROUPS: PermissionGroupDefinition[] = [
  {
    id: "overview",
    label: "Dashboard & Monitoring",
    permissions: [
      {
        key: "dashboard.view",
        label: "Lihat Dashboard",
        description: "Akses grafik profit, arus kas, dan indikator operasional.",
      },
      {
        key: "monitoring.view",
        label: "Lihat Monitoring",
        description: "Akses kalender dan jadwal timeline armada.",
      },
    ],
  },
  {
    id: "orders",
    label: "Transaksi Sewa",
    permissions: [
      {
        key: "orders.view",
        label: "Lihat Transaksi & Invoice",
        description: "Membaca daftar pesanan dan halaman invoice.",
      },
      {
        key: "orders.write",
        label: "Buat & Edit Transaksi",
        description: "Membuat pesanan baru dan mengubah detail jadwal/unit.",
      },
      {
        key: "orders.process",
        label: "Proses Operasional Order",
        description:
          "Validasi pembayaran, serah terima, inspeksi foto, pengembalian, dan pembatalan.",
      },
    ],
  },
  {
    id: "chat",
    label: "Live Chat WhatsApp",
    permissions: [
      {
        key: "chat.view",
        label: "Baca Live Chat",
        description: "Melihat daftar percakapan, pesan, dan media WhatsApp.",
      },
      {
        key: "chat.reply",
        label: "Balas & Kelola Chat",
        description:
          "Mengirim pesan/media, ambil alih AI, kirim invoice, dan kelola label/quick reply.",
      },
    ],
  },
  {
    id: "inventory",
    label: "Unit & Cabang",
    permissions: [
      {
        key: "units.view",
        label: "Lihat Armada & Cabang",
        description: "Melihat daftar cabang, kategori, model, unit, dan tarif.",
      },
      {
        key: "units.write",
        label: "Kelola Armada & Cabang",
        description:
          "Menambah, mengubah, atau menghapus cabang, unit, tarif, dan jadwal perawatan.",
      },
    ],
  },
  {
    id: "crm",
    label: "CRM Penyewa",
    permissions: [
      {
        key: "customers.view",
        label: "Lihat CRM Penyewa",
        description: "Melihat daftar penyewa, level, status, dan profil lengkap.",
      },
      {
        key: "customers.write",
        label: "Kelola CRM Penyewa",
        description: "Menambah, mengubah, atau menghapus data penyewa.",
      },
    ],
  },
  {
    id: "promos",
    label: "Promo & Voucher",
    permissions: [
      {
        key: "promos.view",
        label: "Lihat Promo",
        description: "Melihat daftar voucher dan statistik pemakaian promo.",
      },
      {
        key: "promos.write",
        label: "Kelola Promo",
        description: "Membuat, mengubah, atau menonaktifkan promo.",
      },
    ],
  },
  {
    id: "finance",
    label: "Keuangan",
    permissions: [
      {
        key: "finance.view",
        label: "Lihat Keuangan & CSV",
        description: "Melihat buku kas, ringkasan cabang, dan export CSV.",
      },
      {
        key: "finance.write",
        label: "Catat Mutasi Manual",
        description: "Menambah atau menghapus catatan kas manual.",
      },
    ],
  },
  {
    id: "ai",
    label: "Gemini AI & Knowledge",
    permissions: [
      {
        key: "ai.view",
        label: "Lihat AI & Rules .md",
        description: "Melihat dokumen knowledge, log AI, dan status 10 API key.",
      },
      {
        key: "ai.write",
        label: "Kelola AI & API Keys",
        description: "Mengubah dokumen knowledge .md, uji AI, dan atur API key.",
      },
    ],
  },
  {
    id: "settings_access",
    label: "Pengaturan & Hak Akses",
    permissions: [
      {
        key: "settings.view",
        label: "Lihat Pengaturan Sistem",
        description:
          "Membaca konfigurasi usaha, aturan sewa, QRIS, pengingat, dan CRM.",
      },
      {
        key: "settings.write",
        label: "Ubah Pengaturan Sistem",
        description:
          "Mengubah profil usaha, aturan sewa, QRIS, pengingat, dan level/status CRM.",
      },
      {
        key: "users.manage",
        label: "Kelola Akun Pengguna",
        description:
          "Menambah, menonaktifkan, mengganti role, dan reset kata sandi pengguna.",
      },
      {
        key: "roles.manage",
        label: "Kelola Role & Privilege",
        description: "Membuat, mengubah, dan menghapus role beserta hak aksesnya.",
      },
    ],
  },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_GROUPS.flatMap(
  (group) => group.permissions.map((perm) => perm.key)
);

const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSION_KEYS);

export const ADMIN_LOCKED_PERMISSIONS: PermissionKey[] = [
  "roles.manage",
  "users.manage",
];

export interface DefaultRoleTemplate {
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: PermissionKey[];
}

export const DEFAULT_ROLE_TEMPLATES: DefaultRoleTemplate[] = [
  {
    code: "admin",
    name: "Admin",
    description: "Akses penuh seluruh modul, pengaturan sistem, dan manajemen role.",
    isSystem: true,
    permissions: [...ALL_PERMISSION_KEYS],
  },
  {
    code: "staff",
    name: "Staff Operasional",
    description:
      "Operasional harian: transaksi, validasi bayar, serah terima, chat WA, dan CRM.",
    isSystem: false,
    permissions: [
      "dashboard.view",
      "monitoring.view",
      "orders.view",
      "orders.write",
      "orders.process",
      "chat.view",
      "chat.reply",
      "units.view",
      "customers.view",
      "customers.write",
      "promos.view",
      "finance.view",
    ],
  },
  {
    code: "readonly",
    name: "Read-Only",
    description: "Hanya melihat laporan, jadwal, chat, dan data tanpa izin ubah.",
    isSystem: false,
    permissions: [
      "dashboard.view",
      "monitoring.view",
      "orders.view",
      "chat.view",
      "units.view",
      "customers.view",
      "promos.view",
      "finance.view",
      "ai.view",
      "settings.view",
    ],
  },
];

export const LANDING_PATH_OPTIONS: Array<{
  path: string;
  label: string;
  permission: PermissionKey | null;
}> = [
  { path: "/dashboard", label: "Dashboard", permission: "dashboard.view" },
  { path: "/monitoring", label: "Monitoring", permission: "monitoring.view" },
  { path: "/orders", label: "Transaksi", permission: "orders.view" },
  { path: "/chat", label: "Live Chat WA", permission: "chat.view" },
  { path: "/units", label: "Unit & Cabang", permission: "units.view" },
  { path: "/customers", label: "CRM Penyewa", permission: "customers.view" },
  { path: "/finance", label: "Keuangan", permission: "finance.view" },
  {
    path: "/settings/preferences",
    label: "Preferensi Saya",
    permission: null,
  },
];

export function hasPermission(
  permissions: readonly string[],
  required: PermissionKey
): boolean {
  return permissions.includes(required);
}

export function hasAnyPermission(
  permissions: readonly string[],
  requiredList: readonly PermissionKey[]
): boolean {
  return requiredList.some((item) => permissions.includes(item));
}

export function validatePermissionKeys(raw: unknown): PermissionKey[] {
  if (!Array.isArray(raw)) {
    throw new Error("Daftar privilege harus berupa array.");
  }
  const unique = new Set<PermissionKey>();
  for (const item of raw) {
    if (typeof item !== "string" || !VALID_PERMISSION_SET.has(item)) {
      throw new Error(`Privilege "${String(item)}" tidak dikenali.`);
    }
    unique.add(item as PermissionKey);
  }
  return Array.from(unique);
}

export function assertRoleCode(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new Error("Kode role wajib diisi.");
  }
  const normalized = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,40}$/.test(normalized)) {
    throw new Error(
      "Kode role hanya boleh huruf kecil, angka, underscore, atau strip (2-40 karakter)."
    );
  }
  return normalized;
}

export function assertSystemRolePermissionSafety(
  roleCode: string,
  permissions: readonly PermissionKey[]
): void {
  if (roleCode !== "admin") {
    return;
  }
  for (const locked of ADMIN_LOCKED_PERMISSIONS) {
    if (!permissions.includes(locked)) {
      throw new Error(
        `Role admin wajib mempertahankan privilege "${locked}" agar sistem tidak terkunci.`
      );
    }
  }
}

export function resolveAllowedLandingPath(
  preferredPath: string,
  permissions: readonly string[]
): string {
  const preferred = LANDING_PATH_OPTIONS.find(
    (option) => option.path === preferredPath
  );
  if (
    preferred &&
    (preferred.permission === null ||
      permissions.includes(preferred.permission))
  ) {
    return preferred.path;
  }

  for (const option of LANDING_PATH_OPTIONS) {
    if (
      option.permission === null ||
      permissions.includes(option.permission)
    ) {
      return option.path;
    }
  }

  return "/settings/preferences";
}
