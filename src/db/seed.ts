import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  buildDefaultProgressiveCrmLevels,
  DEFAULT_CRM_STATUSES,
} from "../lib/crm-level";
import { DEFAULT_ROLE_TEMPLATES } from "../lib/rbac";
import { DEFAULT_RENTAL_PURPOSES } from "../lib/rental-purpose";
import * as schema from "./schema";

async function runSeed() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL wajib diisi untuk menjalankan seed.");
  }

  const connection = await mysql.createConnection(databaseUrl);
  const db = drizzle({ client: connection, schema, mode: "default" });
  const now = new Date();

  const initialSettings: Array<{
    settingKey: string;
    settingGroup: string;
    label: string;
    value: string;
    valueType: "string" | "number" | "boolean" | "json" | "secret";
  }> = [
    {
      settingKey: "business_name",
      settingGroup: "general",
      label: "Nama Usaha",
      value: "RentalPlus",
      valueType: "string",
    },
    {
      settingKey: "business_tagline",
      settingGroup: "general",
      label: "Tagline Usaha",
      value: "Sewa iPhone Cepat, Aman, dan Terjadwal",
      valueType: "string",
    },
    {
      settingKey: "city_name",
      settingGroup: "general",
      label: "Kota Operasional",
      value: "Purwokerto",
      valueType: "string",
    },
    {
      settingKey: "business_address",
      settingGroup: "general",
      label: "Alamat Utama",
      value: "Jl. Jenderal Sudirman No. 10, Purwokerto",
      valueType: "string",
    },
    {
      settingKey: "business_phone",
      settingGroup: "general",
      label: "Nomor WhatsApp Admin (08...)",
      value: "081234567890",
      valueType: "string",
    },
    {
      settingKey: "timezone",
      settingGroup: "general",
      label: "Zona Waktu",
      value: "Asia/Jakarta",
      valueType: "string",
    },
    {
      settingKey: "greeting_morning",
      settingGroup: "general",
      label: "Sapaan Otomatis Pagi",
      value: "Selamat pagi Kak, ada unit yang ingin disewa hari ini?",
      valueType: "string",
    },
    {
      settingKey: "greeting_day",
      settingGroup: "general",
      label: "Sapaan Otomatis Siang",
      value: "Selamat siang Kak, unit RentalPlus siap bantu kebutuhan Anda.",
      valueType: "string",
    },
    {
      settingKey: "greeting_afternoon",
      settingGroup: "general",
      label: "Sapaan Otomatis Sore",
      value: "Selamat sore Kak, mau cek ketersediaan unit cabang mana?",
      valueType: "string",
    },
    {
      settingKey: "greeting_evening",
      settingGroup: "general",
      label: "Sapaan Otomatis Malam",
      value: "Selamat malam Kak, silakan pilih unit untuk jadwal sewa besok atau hari ini.",
      valueType: "string",
    },
    {
      settingKey: "min_dp_percent",
      settingGroup: "rental_rules",
      label: "Minimal Uang Muka / DP (%)",
      value: "50",
      valueType: "number",
    },
    {
      settingKey: "late_tolerance_minutes",
      settingGroup: "rental_rules",
      label: "Toleransi Keterlambatan (Menit)",
      value: "60",
      valueType: "number",
    },
    {
      settingKey: "late_fee_per_hour",
      settingGroup: "rental_rules",
      label: "Denda Keterlambatan per Jam (Rp)",
      value: "15000",
      valueType: "number",
    },
    {
      settingKey: "terms_conditions",
      settingGroup: "rental_rules",
      label: "Syarat & Ketentuan Sewa",
      value:
        "1. Wajib menyertakan identitas asli sesuai KTP dan nomor WhatsApp aktif 08...\n2. Kerusakan atau kehilangan selama masa sewa menjadi tanggung jawab penyewa.\n3. Keterlambatan melewati masa toleransi dikenakan denda per jam.",
      valueType: "string",
    },
    {
      settingKey: "is_reminder_active",
      settingGroup: "reminders",
      label: "Aktifkan Pengingat Sebelum Selesai",
      value: "1",
      valueType: "boolean",
    },
    {
      settingKey: "reminder_hours_before",
      settingGroup: "reminders",
      label: "Kirim Pengingat Sebelum Selesai (Jam)",
      value: "2",
      valueType: "number",
    },
    {
      settingKey: "reminder_template_before",
      settingGroup: "reminders",
      label: "Template Pesan Pengingat Kembali",
      value:
        "Halo Kak {nama}, masa sewa {unit} (Kode {kode}) akan berakhir pada {selesai}. Mohon persiapkan pengembalian tepat waktu ya.",
      valueType: "string",
    },
    {
      settingKey: "is_overdue_active",
      settingGroup: "reminders",
      label: "Aktifkan Pengingat Keterlambatan",
      value: "1",
      valueType: "boolean",
    },
    {
      settingKey: "reminder_template_overdue",
      settingGroup: "reminders",
      label: "Template Pesan Keterlambatan",
      value:
        "Halo Kak {nama}, masa sewa {unit} (Kode {kode}) telah melewati jadwal pengembalian ({selesai}). Mohon segera konfirmasi ke admin.",
      valueType: "string",
    },
    {
      settingKey: "is_pickup_reminder_active",
      settingGroup: "reminders",
      label: "Aktifkan Pengingat Pengambilan Unit",
      value: "1",
      valueType: "boolean",
    },
    {
      settingKey: "pickup_reminder_hours_before",
      settingGroup: "reminders",
      label: "Kirim Pengingat Ambil Sebelum Jadwal (Jam)",
      value: "2",
      valueType: "number",
    },
    {
      settingKey: "reminder_template_pickup",
      settingGroup: "reminders",
      label: "Template Pesan Pengingat Ambil Unit",
      value:
        "Halo Kak {nama}, pengingat pengambilan unit {unit} ({kode}) di {cabang} pukul {mulai}. Lokasi: {alamat}.",
      valueType: "string",
    },
    {
      settingKey: "is_daily_recap_active",
      settingGroup: "reminders",
      label: "Aktifkan Rekap Harian ke Grup WA",
      value: "1",
      valueType: "boolean",
    },
    {
      settingKey: "daily_recap_hour",
      settingGroup: "reminders",
      label: "Jam Kirim Rekap Harian (0-23)",
      value: "21",
      valueType: "number",
    },
    {
      settingKey: "auto_cancel_unpaid_hours",
      settingGroup: "reminders",
      label: "Auto-Batal Pending Non-COD (Jam, 0 = Nonaktif)",
      value: "0",
      valueType: "number",
    },
    {
      settingKey: "booking_code_prefix",
      settingGroup: "rental_rules",
      label: "Prefix Kode Booking & Invoice",
      value: "RP",
      valueType: "string",
    },
    {
      settingKey: "agreement_first_party_name",
      settingGroup: "rental_rules",
      label: "Nama Pihak Pertama (Surat Perjanjian)",
      value: "Pengelola RentalPlus",
      valueType: "string",
    },
    {
      settingKey: "agreement_first_party_role",
      settingGroup: "rental_rules",
      label: "Jabatan Pihak Pertama (Opsional)",
      value: "Pihak Penyedia Sewa",
      valueType: "string",
    },
    {
      settingKey: "agreement_clauses",
      settingGroup: "rental_rules",
      label: "Poin Surat Perjanjian Sewa (PDF)",
      value: [
        "Penyewa wajib menjaga kondisi fisik, fungsi, dan kelengkapan unit selama masa sewa.",
        "Unit hanya dipakai penyewa yang tercantum dan dilarang dipindahtangankan, digadaikan, atau dijual.",
        "Unit wajib dikembalikan tepat waktu sesuai jadwal; keterlambatan dikenakan denda sesuai ketentuan.",
        "Kerusakan akibat kelalaian atau kehilangan unit menjadi tanggung jawab penuh penyewa.",
        "Data identitas yang diberikan adalah benar dan penyewa bertanggung jawab penuh atas perjanjian ini.",
      ].join("\n"),
      valueType: "string",
    },
    {
      settingKey: "gemini_model",
      settingGroup: "ai",
      label: "Nama Model Gemini AI",
      value: "gemini-2.5-flash",
      valueType: "string",
    },
    {
      settingKey: "ai_auto_reply_enabled",
      settingGroup: "ai",
      label: "Aktifkan Balasan Otomatis AI WhatsApp",
      value: "1",
      valueType: "boolean",
    },
    {
      settingKey: "ai_human_takeover_minutes",
      settingGroup: "ai",
      label: "Jeda AI Saat Admin Ambil Alih (Menit)",
      value: "2",
      valueType: "number",
    },
    {
      settingKey: "default_theme",
      settingGroup: "ai",
      label: "Tema Default Aplikasi",
      value: "dark",
      valueType: "string",
    },
    {
      settingKey: "ocr_auto_validate_payment",
      settingGroup: "payments",
      label: "Auto-Validasi Pembayaran Jika 4 Field OCR Cocok",
      value: "1",
      valueType: "boolean",
    },
    {
      settingKey: "ocr_auto_validate_max_amount",
      settingGroup: "payments",
      label: "Batas Maksimal Auto-Validasi OCR (Rp)",
      value: "300000",
      valueType: "number",
    },
  ];

  for (const item of initialSettings) {
    await db
      .insert(schema.appSettings)
      .values({
        settingKey: item.settingKey,
        settingGroup: item.settingGroup,
        label: item.label,
        value: item.value,
        valueType: item.valueType,
        isEncrypted: false,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          settingGroup: item.settingGroup,
          label: item.label,
          updatedAt: now,
        },
      });
  }

  const statuses = [
    {
      code: "pending",
      label: "Menunggu Pembayaran",
      sortOrder: 1,
      isFinal: false,
      blocksSchedule: true,
    },
    {
      code: "paid",
      label: "Sudah Dibayar",
      sortOrder: 2,
      isFinal: false,
      blocksSchedule: true,
    },
    {
      code: "rent",
      label: "Sedang Disewa",
      sortOrder: 3,
      isFinal: false,
      blocksSchedule: true,
    },
    {
      code: "completed",
      label: "Selesai",
      sortOrder: 4,
      isFinal: true,
      blocksSchedule: false,
    },
    {
      code: "cancel",
      label: "Dibatalkan",
      sortOrder: 5,
      isFinal: true,
      blocksSchedule: false,
    },
  ];

  for (const st of statuses) {
    await db
      .insert(schema.orderStatuses)
      .values({ ...st, createdAt: now })
      .onDuplicateKeyUpdate({
        set: {
          label: st.label,
          sortOrder: st.sortOrder,
          isFinal: st.isFinal,
          blocksSchedule: st.blocksSchedule,
        },
      });
  }

  const methods = [
    {
      code: "qris",
      name: "QRIS",
      accountInfo: "Scan QRIS RentalPlus saat konfirmasi WhatsApp",
      isActive: true,
      sortOrder: 1,
    },
    {
      code: "transfer",
      name: "Transfer Bank",
      accountInfo: "BCA 1234567890 a.n. RentalPlus",
      isActive: true,
      sortOrder: 2,
    },
    {
      code: "cash",
      name: "Tunai di Cabang",
      accountInfo: "Bayar langsung saat pengambilan unit di lokasi",
      isActive: true,
      sortOrder: 3,
    },
  ];

  for (const m of methods) {
    await db
      .insert(schema.paymentMethods)
      .values(m)
      .onDuplicateKeyUpdate({
        set: {
          name: m.name,
          sortOrder: m.sortOrder,
        },
      });
  }

  const finCategories: Array<{
    code: string;
    name: string;
    direction: "income" | "expense";
    isSystem: boolean;
  }> = [
    {
      code: "rental_income",
      name: "Pendapatan Sewa Unit",
      direction: "income",
      isSystem: true,
    },
    {
      code: "penalty_income",
      name: "Pendapatan Denda",
      direction: "income",
      isSystem: true,
    },
    {
      code: "refund_expense",
      name: "Pengembalian Dana (Refund)",
      direction: "expense",
      isSystem: true,
    },
    {
      code: "maintenance_expense",
      name: "Biaya Perawatan Unit",
      direction: "expense",
      isSystem: false,
    },
    {
      code: "operational_expense",
      name: "Biaya Operasional Cabang",
      direction: "expense",
      isSystem: false,
    },
  ];

  for (const fc of finCategories) {
    await db
      .insert(schema.financialCategories)
      .values({ ...fc, isActive: true })
      .onDuplicateKeyUpdate({
        set: { name: fc.name, direction: fc.direction },
      });
  }

  const existingBranches = await db.select().from(schema.branches);
  if (existingBranches.length === 0) {
    const [b1] = await db
      .insert(schema.branches)
      .values({
        code: "PWT-PUSAT",
        name: "Cabang Purwokerto Pusat",
        phone: "081234567890",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    const [b2] = await db
      .insert(schema.branches)
      .values({
        code: "PWT-UNSOED",
        name: "Cabang Area Unsoed",
        phone: "081234567891",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    await db.insert(schema.branchLocations).values([
      {
        branchId: b1.id,
        address: "Jl. Jenderal Sudirman No. 10, Purwokerto Timur",
        city: "Purwokerto",
        mapsUrl: "https://maps.google.com/?q=-7.4243,109.2391",
        latitude: "-7.4243000",
        longitude: "109.2391000",
        operatingHoursJson: JSON.stringify({
          senin_minggu: "08:00 - 21:00",
        }),
        pickupNotes: "Konfirmasi 30 menit sebelum pengambilan unit.",
        updatedAt: now,
      },
      {
        branchId: b2.id,
        address: "Jl. HR Bunyamin No. 45, Grendeng, Purwokerto Utara",
        city: "Purwokerto",
        mapsUrl: "https://maps.google.com/?q=-7.4086,109.2484",
        latitude: "-7.4086000",
        longitude: "109.2484000",
        operatingHoursJson: JSON.stringify({
          senin_minggu: "09:00 - 21:00",
        }),
        pickupNotes: "Tersedia pengantaran area kampus dengan janji temu.",
        updatedAt: now,
      },
    ]);

    const [catIphone] = await db
      .insert(schema.unitCategories)
      .values({
        name: "iPhone",
        slug: "iphone",
        sortOrder: 1,
        createdAt: now,
      })
      .$returningId();

    const [model13] = await db
      .insert(schema.unitModels)
      .values({
        categoryId: catIphone.id,
        brand: "Apple",
        name: "iPhone 13",
        storageSpec: "128 GB",
        colorDefault: "Midnight",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    const [model15Pro] = await db
      .insert(schema.unitModels)
      .values({
        categoryId: catIphone.id,
        brand: "Apple",
        name: "iPhone 15 Pro",
        storageSpec: "256 GB",
        colorDefault: "Natural Titanium",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    await db.insert(schema.unitPricingTiers).values([
      {
        unitModelId: model13.id,
        branchId: null,
        label: "12 Jam",
        durationHours: 12,
        price: 75000,
        isActive: true,
        createdAt: now,
      },
      {
        unitModelId: model13.id,
        branchId: null,
        label: "24 Jam",
        durationHours: 24,
        price: 125000,
        isActive: true,
        createdAt: now,
      },
      {
        unitModelId: model13.id,
        branchId: null,
        label: "3 Hari",
        durationHours: 72,
        price: 340000,
        isActive: true,
        createdAt: now,
      },
      {
        unitModelId: model15Pro.id,
        branchId: null,
        label: "12 Jam",
        durationHours: 12,
        price: 135000,
        isActive: true,
        createdAt: now,
      },
      {
        unitModelId: model15Pro.id,
        branchId: null,
        label: "24 Jam",
        durationHours: 24,
        price: 220000,
        isActive: true,
        createdAt: now,
      },
      {
        unitModelId: model15Pro.id,
        branchId: null,
        label: "3 Hari",
        durationHours: 72,
        price: 600000,
        isActive: true,
        createdAt: now,
      },
    ]);

    await db.insert(schema.units).values([
      {
        branchId: b1.id,
        unitModelId: model13.id,
        unitCode: "IP13-PWT-01",
        imei: "350000100000001",
        serialNumber: "SNIP1301",
        color: "Midnight",
        batteryHealth: 96,
        conditionNotes: "Mulus, kamera & Face ID normal",
        operationalStatus: "available",
        createdAt: now,
        updatedAt: now,
      },
      {
        branchId: b2.id,
        unitModelId: model13.id,
        unitCode: "IP13-UNS-02",
        imei: "350000100000002",
        serialNumber: "SNIP1302",
        color: "Pink",
        batteryHealth: 94,
        conditionNotes: "Mulus, kelengkapan kabel USB-C",
        operationalStatus: "available",
        createdAt: now,
        updatedAt: now,
      },
      {
        branchId: b1.id,
        unitModelId: model15Pro.id,
        unitCode: "IP15P-PWT-01",
        imei: "350000100000003",
        serialNumber: "SNIP15P01",
        color: "Natural Titanium",
        batteryHealth: 99,
        conditionNotes: "Mulus seperti baru",
        operationalStatus: "available",
        createdAt: now,
        updatedAt: now,
      },
    ]);
  }

  const existingCustomers = await db.select().from(schema.customers);
  if (existingCustomers.length === 0) {
    await db.insert(schema.customers).values([
      {
        fullNameKtp: "Budi Santoso",
        address: "Jl. Overste Isdiman No. 12, Purwokerto",
        email: "budi.santoso@example.com",
        phone: "081234567899",
        notes: "Pelanggan terverifikasi",
        status: "active",
        createdAt: now,
        updatedAt: now,
      },
      {
        fullNameKtp: "Siti Rahmawati",
        address: "Jl. Riyanto No. 8, Sumampir, Purwokerto Utara",
        email: "siti.rahmawati@example.com",
        phone: "085612345678",
        notes: "Langganan konser & konten",
        status: "vip",
        createdAt: now,
        updatedAt: now,
      },
    ]);
  }

  const existingPromos = await db.select().from(schema.promos);
  if (existingPromos.length === 0) {
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    await db.insert(schema.promos).values([
      {
        code: "HEMAT10",
        name: "Diskon 10% Sewa Minimal 24 Jam",
        discountType: "percent",
        discountValue: 10,
        minOrderAmount: 100000,
        minDurationHours: 24,
        maxDiscountAmount: 50000,
        usageLimit: 100,
        usageCount: 0,
        startsAt: now,
        endsAt: nextMonth,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        code: "POTONG25K",
        name: "Potongan Langsung Rp 25.000",
        discountType: "fixed",
        discountValue: 25000,
        minOrderAmount: 200000,
        minDurationHours: 48,
        maxDiscountAmount: null,
        usageLimit: 50,
        usageCount: 0,
        startsAt: now,
        endsAt: nextMonth,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
  }

  const [existingKnowledge] = await db
    .select()
    .from(schema.aiKnowledgeDocs)
    .where(eq(schema.aiKnowledgeDocs.slug, "rentalplus-utama"))
    .limit(1);

  if (!existingKnowledge) {
    await db.insert(schema.aiKnowledgeDocs).values({
      slug: "rentalplus-utama",
      title: "Panduan CS & Aturan Sewa RentalPlus",
      contentMd:
        "# Aturan Layanan RentalPlus\n\n- Gunakan Bahasa Indonesia yang ramah, ringkas, dan jelas.\n- Sebelum membuat pesanan, wajib kumpulkan 4 data penyewa: Nama lengkap sesuai KTP, Alamat lengkap, Email valid, dan Nomor telepon wajib format 08... (jika nomor WA aktif pelanggan sudah terdeteksi atau ada di CRM, cukup konfirmasi apakah pakai nomor WA yang sedang dipakai ini atau nomor lain, tidak perlu minta ketik ulang dari awal).\n- Selalu cek ketersediaan unit, cabang, dan promo aktif dari database sebelum mengonfirmasi jadwal.\n- Jika customer meminta bantuan admin atau topik di luar pemesanan sewa, tandai untuk eskalasi ke admin.",
      version: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  const [existingSalesPlaybook] = await db
    .select()
    .from(schema.aiKnowledgeDocs)
    .where(eq(schema.aiKnowledgeDocs.slug, "sales-closer-playbook"))
    .limit(1);

  if (!existingSalesPlaybook) {
    await db.insert(schema.aiKnowledgeDocs).values({
      slug: "sales-closer-playbook",
      title: "Playbook AI Sales Closer (Tahapan SalesGPT & Objection Handling)",
      contentMd: [
        "# Playbook AI Sales Closer RentalPlus",
        "",
        "## Prinsip Gaya Chat WhatsApp",
        "- Balas singkat, hangat, dan natural ala CS manusia di WhatsApp (umumnya 2-4 kalimat, tidak bertele-tele).",
        "- Ajukan maksimal 1-2 pertanyaan ringan per giliran agar percakapan mengalir santai dan tidak terasa seperti formulir kaku.",
        "- Sapa memakai nama depan pelanggan bila sudah diketahui.",
        "- Dilarang mengarang harga, promo, atau stok; seluruh informasi wajib bersumber dari konteks live database dan hasil tool.",
        "",
        "## Tahapan Percakapan Menuju Closing",
        "1. **Sapaan & Gali Kebutuhan**: Jika pelanggan baru menyapa atau bertanya umum, sambut ramah lalu tanyakan kebutuhan utamanya (untuk acara/konser/konten/harian), perkiraan tanggal & durasi sewa, serta cabang terdekat. Jangan langsung mengirim daftar katalog panjang sebelum tahu kebutuhannya.",
        "2. **Rekomendasi Tepat Sasaran**: Setelah tahu kebutuhan dan durasi, rekomendasikan 1-2 model unit paling pas beserta keunggulan singkat dan estimasi tarif sesuai data live database.",
        "3. **Cek Ketersediaan & Scarcity Real**: Cek jadwal memakai tool `check_unit_availability`. Hanya sampaikan keterbatasan stok apabila jumlah unit tersedia dari hasil cek real memang tipis (dilarang membuat scarcity palsu).",
        "4. **Objection Handling (Menangani Keraguan)**:",
        "   - **Sensitif harga / bilang mahal**: Tetap empatik, jelaskan nilai lebih layanan (unit terawat, baterai sehat, praktis tanpa beli baru, durasi fleksibel), lalu tawarkan kode promo aktif dari database jika memang ada yang sesuai syarat. Dilarang mengarang diskon.",
        "   - **Ragu / mikir dulu / tanya teman**: Jangan memaksa. Respon hangat, bantu rangkum pilihan unit & tanggalnya, dan sampaikan bahwa jika nanti jadi butuh bisa langsung kabari agar dicek ulang stoknya.",
        "   - **Bingung pilih tipe HP**: Bantu kerucutkan menjadi 2 pilihan terbaik sesuai kebutuhan pemakaian (misalnya kebutuhan zoom konser vs foto/video harian).",
        "5. **Arahkan Closing Booking**: Saat pelanggan cocok dengan unit dan jadwal, rangkum singkat (unit, cabang, tanggal/durasi, total biaya), konfirmasi apakah memakai nomor WA aktif yang sedang dipakai, lalu minta hanya data KTP yang masih kurang (Nama sesuai KTP, Alamat, Email) sebelum memproses `create_rental_booking` (sertakan `rentalPurposeCode` & `rentalPurposeDetail` bila tujuan sewa sudah diketahui; jangan menghambat closing bila pelanggan ingin order cepat tanpa menyebut tujuan).",
        "6. **Auto-Grouping & Personalisasi Individu**: Cek selalu bagian `### Personalisasi Individu` di konteks penyewa dan sesuaikan gaya bahasa (`santai`, `ringkas`, `formal`, atau `detail`) serta rekomendasi unit dengan karakter masing-masing pelanggan. Setiap kali menangkap tujuan sewa, gaya bahasa yang disukai, preferensi model HP, atau insight pemasaran baru dari chat penyewa terdaftar, panggil `update_customer_personalization` agar CRM & transaksi otomatis terkelompokkan rapi.",
        "7. **Penutupan Sopan**: Jika pelanggan menolak, membatalkan niat, atau meminta berhenti, tutup percakapan dengan ramah dan sopan tanpa memaksa.",
      ].join("\n"),
      version: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  const starterWaLabels = [
    { name: "Prospek", slug: "prospek", colorTone: "blue" },
    { name: "Booking Aktif", slug: "booking-aktif", colorTone: "emerald" },
    { name: "Pelanggan Tetap", slug: "pelanggan-tetap", colorTone: "amber" },
    { name: "Butuh Follow-Up", slug: "butuh-follow-up", colorTone: "rose" },
  ];

  for (const lbl of starterWaLabels) {
    await db
      .insert(schema.waLabels)
      .values({ ...lbl, createdAt: now })
      .onDuplicateKeyUpdate({
        set: {
          name: lbl.name,
          colorTone: lbl.colorTone,
        },
      });
  }

  const starterQuickReplies = [
    {
      shortcut: "lokasi",
      title: "Alamat & Pengambilan",
      content:
        "Bisa langsung ambil unit di cabang sesuai jadwal ya kak. Kalau sudah dekat lokasi kabari aja biar unitnya kami siapkan.",
    },
    {
      shortcut: "syarat",
      title: "Syarat Sewa Singkat",
      content:
        "Syarat sewanya simpel kak: siapkan identitas asli (KTP/KTM) saat pengambilan unit, dan nomor WhatsApp aktif ya.",
    },
    {
      shortcut: "siap",
      title: "Unit Siap Diambil",
      content:
        "Unit pesanannya sudah dicek & siap diambil ya kak. Ditunggu kedatangannya di cabang.",
    },
  ];

  for (const tpl of starterQuickReplies) {
    await db
      .insert(schema.waQuickReplies)
      .values({ ...tpl, createdAt: now, updatedAt: now })
      .onDuplicateKeyUpdate({
        set: {
          title: tpl.title,
          updatedAt: now,
        },
      });
  }

  for (const roleTemplate of DEFAULT_ROLE_TEMPLATES) {
    await db
      .insert(schema.roles)
      .values({
        code: roleTemplate.code,
        name: roleTemplate.name,
        description: roleTemplate.description,
        isSystem: roleTemplate.isSystem,
        createdAt: now,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          updatedAt: now,
        },
      });

    const [roleRow] = await db
      .select({ id: schema.roles.id })
      .from(schema.roles)
      .where(eq(schema.roles.code, roleTemplate.code))
      .limit(1);

    if (roleRow) {
      for (const permKey of roleTemplate.permissions) {
        await db
          .insert(schema.rolePermissions)
          .values({
            roleId: roleRow.id,
            permissionKey: permKey,
          })
          .onDuplicateKeyUpdate({
            set: { permissionKey: permKey },
          });
      }
    }
  }

  for (const statusItem of DEFAULT_CRM_STATUSES) {
    await db
      .insert(schema.crmStatuses)
      .values({
        code: statusItem.code,
        label: statusItem.label,
        colorTone: statusItem.colorTone,
        blocksBooking: statusItem.blocksBooking,
        isDefault: statusItem.isDefault,
        sortOrder: statusItem.sortOrder,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          updatedAt: now,
        },
      });
  }

  const existingLevels = await db
    .select({ id: schema.crmLevels.id })
    .from(schema.crmLevels)
    .limit(1);

  if (existingLevels.length === 0) {
    const defaultLevels = buildDefaultProgressiveCrmLevels(100);
    await db.insert(schema.crmLevels).values(
      defaultLevels.map((lvl) => ({
        levelNumber: lvl.levelNumber,
        name: lvl.name,
        minSpent: lvl.minSpent,
        maxSpent: lvl.maxSpent,
        isActive: lvl.isActive,
        updatedAt: now,
      }))
    );
  }

  for (const purpose of DEFAULT_RENTAL_PURPOSES) {
    await db
      .insert(schema.rentalPurposes)
      .values({
        code: purpose.code,
        label: purpose.label,
        colorTone: purpose.colorTone,
        aiHint: purpose.aiHint,
        sortOrder: purpose.sortOrder,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          updatedAt: now,
        },
      });
  }

  await connection.end();
  console.log("Seed RentalPlus selesai.");
}

runSeed().catch((error) => {
  console.error(error);
  process.exit(1);
});
