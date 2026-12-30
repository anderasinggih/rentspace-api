export type PermissionKey =
  | "dashboard.view"
  | "monitoring.view"
  | "activity.view"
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
  | "attendance.view"
  | "attendance.manage"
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
      {
        key: "activity.view",
        label: "Lihat Riwayat Aktivitas",
        description: "Melihat log audit perubahan sistem, order, CRM, dan AI.",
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
    id: "attendance",
    label: "Absensi & Jadwal",
    permissions: [
      {
        key: "attendance.view",
        label: "Absen & Lihat Kehadiran",
        description: "Absen masuk/pulang dan melihat riwayat kehadiran cabang.",
      },
      {
        key: "attendance.manage",
        label: "Kelola Jadwal Karyawan",
        description: "Mengatur jadwal shift mingguan dan cabang tugas per karyawan.",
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

export interface MenuAccessModule {
  id: string;
  label: string;
  route: string;
  description: string;
  viewPermission: PermissionKey;
  dependentActionPermissions: PermissionKey[];
  extraPermissions?: PermissionKey[];
}

export const MENU_ACCESS_MODULES: MenuAccessModule[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    route: "/dashboard",
    description: "Grafik profit, arus kas pembayaran, dan indikator operasional.",
    viewPermission: "dashboard.view",
    dependentActionPermissions: [],
  },
  {
    id: "monitoring",
    label: "Monitoring",
    route: "/monitoring",
    description: "Kalender jadwal armada & timeline status sewa.",
    viewPermission: "monitoring.view",
    dependentActionPermissions: [],
  },
  {
    id: "activity",
    label: "Activity",
    route: "/activity",
    description: "Log audit perubahan transaksi, CRM, unit, pengaturan, dan AI.",
    viewPermission: "activity.view",
    dependentActionPermissions: [],
  },
  {
    id: "chat",
    label: "Live Chat WA",
    route: "/chat",
    description: "Daftar percakapan, pesan, foto/media, dan profil WA.",
    viewPermission: "chat.view",
    dependentActionPermissions: ["chat.reply"],
  },
  {
    id: "units",
    label: "Unit & Cabang",
    route: "/units",
    description: "Stok unit, model, tarif sewa, cabang, dan maintenance.",
    viewPermission: "units.view",
    dependentActionPermissions: ["units.write"],
  },
  {
    id: "orders",
    label: "Transaksi",
    route: "/orders",
    description: "Daftar pesanan sewa, jadwal, validasi bayar, dan invoice.",
    viewPermission: "orders.view",
    dependentActionPermissions: ["orders.write", "orders.process"],
  },
  {
    id: "customers",
    label: "CRM Penyewa",
    route: "/customers",
    description: "Database penyewa, level 1-100, status CRM, dan riwayat.",
    viewPermission: "customers.view",
    dependentActionPermissions: ["customers.write"],
  },
  {
    id: "promos",
    label: "Promo & Voucher",
    route: "/promos",
    description: "Kode voucher, syarat diskon, dan statistik pemakaian.",
    viewPermission: "promos.view",
    dependentActionPermissions: ["promos.write"],
  },
  {
    id: "finance",
    label: "Keuangan",
    route: "/finance",
    description: "Buku kas per cabang, saldo bersih, dan export CSV.",
    viewPermission: "finance.view",
    dependentActionPermissions: ["finance.write"],
  },
  {
    id: "attendance",
    label: "Absensi & Jadwal",
    route: "/attendance",
    description: "Absen masuk/pulang karyawan, rekap bulanan, dan jadwal shift custom.",
    viewPermission: "attendance.view",
    dependentActionPermissions: ["attendance.manage"],
  },
  {
    id: "ai",
    label: "Gemini AI",
    route: "/ai",
    description: "Knowledge rules .md, uji AI playground, dan log 10 API key.",
    viewPermission: "ai.view",
    dependentActionPermissions: ["ai.write"],
  },
  {
    id: "settings",
    label: "Pengaturan Sistem",
    route: "/settings",
    description: "Konfigurasi usaha, sewa, QRIS, pengingat, CRM, dan akses.",
    viewPermission: "settings.view",
    dependentActionPermissions: ["settings.write"],
    extraPermissions: ["users.manage", "roles.manage"],
  },
];

const PERMISSION_MAP = new Map<PermissionKey, PermissionDefinition>(
  PERMISSION_GROUPS.flatMap((group) =>
    group.permissions.map((perm) => [perm.key, perm] as const)
  )
);

export function getPermissionDefinition(
  key: PermissionKey
): PermissionDefinition {
  const found = PERMISSION_MAP.get(key);
  if (!found) {
    throw new Error(`Definisi privilege "${key}" tidak ditemukan.`);
  }
  return found;
}

const FULL_ADMIN_ROLE_CODES = new Set(["admin", "owner"]);

export function isFullAdminRoleCode(roleCode: string): boolean {
  return FULL_ADMIN_ROLE_CODES.has(roleCode.trim().toLowerCase());
}

export function applyMenuAccessToggle(
  current: readonly PermissionKey[],
  moduleItem: MenuAccessModule,
  enabled: boolean,
  roleCode: string
): PermissionKey[] {
  const next = new Set<PermissionKey>(current);
  if (enabled) {
    next.add(moduleItem.viewPermission);
  } else {
    next.delete(moduleItem.viewPermission);
    for (const dep of moduleItem.dependentActionPermissions) {
      if (isFullAdminRoleCode(roleCode) && ADMIN_LOCKED_PERMISSIONS.includes(dep)) {
        continue;
      }
      next.delete(dep);
    }
  }
  return Array.from(next);
}

export function applyActionPermissionToggle(
  current: readonly PermissionKey[],
  moduleItem: MenuAccessModule,
  permissionKey: PermissionKey,
  roleCode: string
): PermissionKey[] {
  if (
    isFullAdminRoleCode(roleCode) &&
    ADMIN_LOCKED_PERMISSIONS.includes(permissionKey)
  ) {
    return Array.from(current);
  }
  const next = new Set<PermissionKey>(current);
  if (next.has(permissionKey)) {
    next.delete(permissionKey);
  } else {
    next.add(permissionKey);
    if (moduleItem.dependentActionPermissions.includes(permissionKey)) {
      next.add(moduleItem.viewPermission);
    }
  }
  return Array.from(next);
}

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
    code: "owner",
    name: "Owner",
    description:
      "Pemilik usaha dengan akses penuh seluruh cabang, laporan konsolidasi, AI, dan manajemen akses.",
    isSystem: true,
    permissions: [...ALL_PERMISSION_KEYS],
  },
  {
    code: "admin",
    name: "Admin",
    description: "Akses penuh seluruh modul, pengaturan sistem, dan manajemen role.",
    isSystem: true,
    permissions: [...ALL_PERMISSION_KEYS],
  },
  {
    code: "branch_manager",
    name: "Kepala Cabang",
    description:
      "Mengelola penuh operasional cabang tugas: order, unit, tarif, promo, keuangan cabang, dan chat WA.",
    isSystem: false,
    permissions: [
      "dashboard.view",
      "monitoring.view",
      "activity.view",
      "orders.view",
      "orders.write",
      "orders.process",
      "chat.view",
      "chat.reply",
      "units.view",
      "units.write",
      "customers.view",
      "customers.write",
      "promos.view",
      "promos.write",
      "finance.view",
      "finance.write",
      "attendance.view",
      "attendance.manage",
    ],
  },
  {
    code: "staff",
    name: "Staff / Kasir",
    description:
      "Operasional harian toko: jadwal, serah terima, transaksi, chat WA, dan CRM cabang.",
    isSystem: false,
    permissions: [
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
      "attendance.view",
    ],
  },
  {
    code: "cs_wa",
    name: "CS WhatsApp",
    description:
      "Fokus layanan pelanggan: Live Chat WA, cek stok, buat booking, dan kelola CRM tanpa akses keuangan.",
    isSystem: false,
    permissions: [
      "monitoring.view",
      "orders.view",
      "orders.write",
      "chat.view",
      "chat.reply",
      "units.view",
      "customers.view",
      "customers.write",
      "promos.view",
      "attendance.view",
    ],
  },
  {
    code: "finance",
    name: "Finance",
    description:
      "Mengelola buku kas, audit pembayaran, laporan keuangan, dan ekspor CSV tanpa akses stok/AI.",
    isSystem: false,
    permissions: [
      "dashboard.view",
      "activity.view",
      "orders.view",
      "finance.view",
      "finance.write",
      "promos.view",
      "attendance.view",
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
      "activity.view",
      "orders.view",
      "chat.view",
      "units.view",
      "customers.view",
      "promos.view",
      "finance.view",
      "attendance.view",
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
  { path: "/activity", label: "Activity", permission: "activity.view" },
  { path: "/orders", label: "Transaksi", permission: "orders.view" },
  { path: "/chat", label: "Live Chat WA", permission: "chat.view" },
  { path: "/units", label: "Unit & Cabang", permission: "units.view" },
  { path: "/customers", label: "CRM Penyewa", permission: "customers.view" },
  { path: "/finance", label: "Keuangan", permission: "finance.view" },
  { path: "/attendance", label: "Absensi", permission: "attendance.view" },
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
  if (!isFullAdminRoleCode(roleCode)) {
    return;
  }
  for (const locked of ADMIN_LOCKED_PERMISSIONS) {
    if (!permissions.includes(locked)) {
      throw new Error(
        `Role ${roleCode} wajib mempertahankan privilege "${locked}" agar sistem tidak terkunci.`
      );
    }
  }
}

export function getDefaultLandingPathForRole(roleCode: string): string {
  const normalized = roleCode.trim().toLowerCase();
  if (normalized === "staff") {
    return "/monitoring";
  }
  if (normalized === "cs_wa") {
    return "/chat";
  }
  if (normalized === "finance") {
    return "/finance";
  }
  return "/dashboard";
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
