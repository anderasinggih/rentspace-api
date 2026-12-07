import type { FunctionDeclaration } from "@google/genai";

export const RENTAL_AI_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "check_unit_availability",
    description:
      "Mengecek ketersediaan unit fisik dan estimasi tarif sewa secara real-time untuk cabang, jadwal mulai, dan durasi tertentu.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        branchQuery: {
          type: "string",
          description: "Kode atau nama cabang, misalnya PWT atau Purwokerto.",
        },
        modelQuery: {
          type: "string",
          description:
            "Opsional kata kunci model HP, misalnya iPhone 15 Pro atau Samsung S24.",
        },
        startAtIso: {
          type: "string",
          description:
            "Waktu mulai sewa format ISO 8601 lengkap dengan zona waktu, misal 2026-12-08T10:00:00+07:00.",
        },
        durationHours: {
          type: "number",
          description: "Durasi sewa dalam jam (bilangan bulat positif, misal 24).",
        },
      },
      required: ["branchQuery", "startAtIso", "durationHours"],
    },
  },
  {
    name: "validate_promo_code",
    description:
      "Memvalidasi kode voucher promo aktif dari database dan menghitung potongan diskonnya.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        promoCode: {
          type: "string",
          description: "Kode voucher promo dari pelanggan.",
        },
        branchQuery: {
          type: "string",
          description: "Kode atau nama cabang tempat menyewa.",
        },
        subtotalAmount: {
          type: "number",
          description: "Subtotal harga sewa sebelum diskon dalam Rupiah.",
        },
        durationHours: {
          type: "number",
          description: "Durasi sewa dalam jam.",
        },
      },
      required: ["promoCode", "branchQuery", "subtotalAmount", "durationHours"],
    },
  },
  {
    name: "create_rental_booking",
    description:
      "Membuat booking sewa resmi di database setelah seluruh data wajib penyewa (Nama lengkap sesuai KTP, Alamat lengkap, Email valid, Nomor telepon 08...), cabang, unit, dan jadwal terkonfirmasi oleh pelanggan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        fullNameKtp: {
          type: "string",
          description: "Nama lengkap penyewa sesuai KTP.",
        },
        address: {
          type: "string",
          description: "Alamat lengkap penyewa.",
        },
        email: {
          type: "string",
          description: "Alamat email valid penyewa.",
        },
        phone: {
          type: "string",
          description:
            "Nomor HP/WhatsApp penyewa wajib diawali 08 (10-15 digit). Gunakan nomor WA aktif pengirim dari INFO SESI CHAT bila pelanggan mengonfirmasi pakai nomor WA yang sedang dipakai.",
        },
        branchQuery: {
          type: "string",
          description: "Kode atau nama cabang.",
        },
        unitCode: {
          type: "string",
          description:
            "Kode unit fisik dari hasil check_unit_availability, misalnya PWT-IP15P-01.",
        },
        startAtIso: {
          type: "string",
          description:
            "Waktu mulai sewa ISO 8601 dengan offset zona waktu, misal 2026-12-08T10:00:00+07:00.",
        },
        durationHours: {
          type: "number",
          description: "Durasi sewa dalam jam.",
        },
        promoCode: {
          type: "string",
          description: "Opsional kode voucher promo bila pelanggan memakainya.",
        },
        payOnPickup: {
          type: "boolean",
          description:
            "Set true jika penyewa memilih bayar saat pengambilan unit / di tempat, agar bot tidak mengirim QRIS terlebih dahulu.",
        },
        rentalPurposeCode: {
          type: "string",
          description:
            "Opsional kode tujuan sewa dari Daftar Tujuan Sewa (Database), misal konser, konten, liburan, event, backup_kerja, wisuda, wedding, atau lainnya.",
        },
        rentalPurposeDetail: {
          type: "string",
          description:
            "Opsional detail singkat keperluan sewa yang disebut pelanggan, misal Konser Sheila on 7 atau Wisuda UNSOED.",
        },
        notes: {
          type: "string",
          description: "Opsional catatan tambahan dari pelanggan.",
        },
      },
      required: [
        "fullNameKtp",
        "address",
        "email",
        "phone",
        "branchQuery",
        "unitCode",
        "startAtIso",
        "durationHours",
      ],
    },
  },
  {
    name: "send_order_qris",
    description:
      "Menghasilkan dan mengirim gambar QRIS Dinamis sesuai nominal tagihan order (DP minimal atau lunas) ke WhatsApp pelanggan. Wajib dipanggil setiap kali pelanggan ingin membayar via QRIS atau meminta kode QRIS.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking/invoice (misal RP-20261207-B842). Jika kosong, sistem otomatis mengambil order terbaru milik pelanggan di chat ini.",
        },
        paymentMode: {
          type: "string",
          enum: ["dp", "full"],
          description:
            "Pilih 'dp' jika pelanggan minta bayar DP minimal, atau 'full' untuk bayar lunas / sisa tagihan.",
        },
      },
    },
  },
  {
    name: "reschedule_my_booking",
    description:
      "Mengubah jadwal mulai dan durasi (atau unit) pada pesanan aktif milik pelanggan ini (status pending atau paid) tanpa perlu membatalkan order.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking. Jika kosong, otomatis memakai order aktif terbaru milik nomor WA ini.",
        },
        newStartAtIso: {
          type: "string",
          description:
            "Waktu mulai jadwal baru format ISO 8601 dengan offset zona waktu, misal 2026-12-10T10:00:00+07:00.",
        },
        newDurationHours: {
          type: "number",
          description: "Durasi sewa baru dalam jam (bilangan bulat positif).",
        },
        newUnitCode: {
          type: "string",
          description:
            "Opsional kode unit baru jika pelanggan sekalian ingin ganti unit.",
        },
      },
      required: ["newStartAtIso", "newDurationHours"],
    },
  },
  {
    name: "cancel_my_booking",
    description:
      "Membatalkan pesanan milik pelanggan ini secara langsung di database (hanya untuk status pending/belum bayar). WAJIB dipanggil HANYA SETELAH AI menanyakan alasan/menawarkan ubah jadwal terlebih dahulu dan pelanggan tetap mengonfirmasi ingin batal.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking. Jika kosong, otomatis memakai order pending terbaru milik nomor WA ini.",
        },
        reason: {
          type: "string",
          description: "Alasan pembatalan dari pelanggan.",
        },
        confirmedByCustomer: {
          type: "boolean",
          description:
            "Wajib bernilai true jika pelanggan sudah mengonfirmasi tetap ingin membatalkan setelah ditanya.",
        },
      },
      required: ["reason", "confirmedByCustomer"],
    },
  },
  {
    name: "reopen_my_booking",
    description:
      "Mengaktifkan kembali pesanan yang sebelumnya berstatus Dibatalkan (cancel) milik pelanggan ini agar bisa dilanjutkan tanpa membuat pesanan duplikat baru. WAJIB dipanggil jika pelanggan bilang gajadi batal / jadi sewa lagi untuk pesanan sebelumnya.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking yang sebelumnya dibatalkan. Jika kosong, otomatis mengambil pesanan Dibatalkan terbaru milik nomor WA ini.",
        },
        reason: {
          type: "string",
          description: "Catatan singkat, misal pelanggan tidak jadi batal.",
        },
      },
    },
  },
  {
    name: "extend_my_booking",
    description:
      "Memperpanjang durasi sewa pada pesanan aktif (status pending, paid, atau sedang disewa/rent) milik pelanggan ini dengan menambah jumlah jam sewa. Mengecek bentrok unit secara otomatis dan menghitung selisih biaya tambahan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        bookingCode: {
          type: "string",
          description:
            "Opsional kode booking. Jika kosong, otomatis memakai pesanan aktif terbaru milik nomor WA ini.",
        },
        extraHours: {
          type: "number",
          description:
            "Jumlah jam tambahan perpanjangan sewa (bilangan bulat positif, misal 24 untuk tambah 1 hari).",
        },
        payOnPickup: {
          type: "boolean",
          description:
            "Set true jika penyewa memilih bayar selisih tambahan saat pengembalian/di tempat, agar tidak perlu kirim QRIS.",
        },
      },
      required: ["extraHours"],
    },
  },
  {
    name: "assign_chat_groups",
    description:
      "Mengelompokkan percakapan WhatsApp ini ke satu atau beberapa grup/label chat yang tersedia di database (bagian Grup / Label Chat Tersedia) agar admin mudah memfilter dan memantau percakapan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        groupSlugs: {
          type: "array",
          items: { type: "string" },
          description:
            "Daftar slug atau nama grup dari bagian 'Grup / Label Chat Tersedia (Database)' yang paling cocok untuk kondisi chat saat ini.",
        },
        mode: {
          type: "string",
          enum: ["replace", "add", "remove"],
          description:
            "Gunakan 'replace' (default) untuk menyetel grup aktif chat ini agar selalu bersih dan tidak bertumpuk, 'add' untuk menambah grup tanpa menghapus grup lama, atau 'remove' untuk melepas grup tertentu.",
        },
        reason: {
          type: "string",
          description: "Alasan singkat pemilihan grup untuk log internal.",
        },
      },
      required: ["groupSlugs"],
    },
  },
  {
    name: "update_customer_personalization",
    description:
      "Menyimpan hasil auto-grouping tujuan sewa dan profil personalisasi individu penyewa ke CRM (dan opsional menandai tujuan sewa pada order terbaru) berdasarkan percakapan pelanggan.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        primaryPurposeCode: {
          type: "string",
          description:
            "Kode tujuan sewa utama dari Daftar Tujuan Sewa (Database), misal konser, konten, liburan, event, backup_kerja, wisuda, wedding, lainnya.",
        },
        preferredCommunicationStyle: {
          type: "string",
          enum: ["santai", "ringkas", "formal", "detail"],
          description: "Gaya bahasa yang paling cocok untuk pelanggan ini.",
        },
        preferredModelHint: {
          type: "string",
          description:
            "Preferensi tipe/fitur HP pelanggan, misal Suka iPhone seri Pro untuk kamera zoom konser.",
        },
        personalizationSummary: {
          type: "string",
          description:
            "Ringkasan singkat profil individu pelanggan untuk memori CS & pemasaran.",
        },
        marketingAngle: {
          type: "string",
          description:
            "Pendekatan penawaran/marketing paling pas untuk individu ini di masa depan.",
        },
        orderBookingCode: {
          type: "string",
          description:
            "Opsional kode booking jika sekaligus ingin menandai tujuan sewa pada transaksi tersebut.",
        },
        orderPurposeDetail: {
          type: "string",
          description:
            "Opsional detail singkat keperluan pada transaksi, misal Foto wisuda atau Konten cafe.",
        },
      },
    },
  },
];
