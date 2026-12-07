export interface FailoverKeyCandidate {
  id: number;
  slotOrder: number;
  label: string;
  apiKey: string;
  isActive: boolean;
  cooldownUntil: Date | null;
}

export interface ClassifiedGeminiError {
  rotatable: boolean;
  cooldownMs: number;
  statusCode: number | null;
  reason: string;
}

export interface FailoverInvocationResult<T> {
  result: T;
  usedKey: FailoverKeyCandidate;
  attempts: number;
  failoverCount: number;
  latencyMs: number;
}

export function classifyGeminiError(error: unknown): ClassifiedGeminiError {
  const statusRaw =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : null;

  const message =
    error instanceof Error ? error.message : String(error ?? "Unknown error");
  const lower = message.toLowerCase();

  if (
    statusRaw === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests")
  ) {
    return {
      rotatable: true,
      cooldownMs: 120_000,
      statusCode: statusRaw ?? 429,
      reason: message,
    };
  }

  if (
    statusRaw === 500 ||
    statusRaw === 502 ||
    statusRaw === 503 ||
    statusRaw === 504 ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("internal error")
  ) {
    return {
      rotatable: true,
      cooldownMs: 60_000,
      statusCode: statusRaw ?? 503,
      reason: message,
    };
  }

  if (
    statusRaw === 401 ||
    statusRaw === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("permission_denied")
  ) {
    return {
      rotatable: true,
      cooldownMs: 600_000,
      statusCode: statusRaw ?? 403,
      reason: message,
    };
  }

  if (
    lower.includes("fetch failed") ||
    lower.includes("etimedout") ||
    lower.includes("econnreset") ||
    lower.includes("econnrefused") ||
    lower.includes("abort")
  ) {
    return {
      rotatable: true,
      cooldownMs: 30_000,
      statusCode: statusRaw,
      reason: message,
    };
  }

  return {
    rotatable: false,
    cooldownMs: 0,
    statusCode: statusRaw,
    reason: message,
  };
}

export function selectEligibleKeys(
  keys: FailoverKeyCandidate[],
  now: Date
): {
  eligible: FailoverKeyCandidate[];
  activeCount: number;
  earliestCooldownEnd: Date | null;
} {
  const activeKeys = keys
    .filter((key) => key.isActive && key.apiKey.trim().length > 0)
    .sort((a, b) => a.slotOrder - b.slotOrder);

  const eligible: FailoverKeyCandidate[] = [];
  let earliestCooldownEnd: Date | null = null;

  for (const key of activeKeys) {
    if (!key.cooldownUntil || key.cooldownUntil.getTime() <= now.getTime()) {
      eligible.push(key);
    } else if (
      !earliestCooldownEnd ||
      key.cooldownUntil.getTime() < earliestCooldownEnd.getTime()
    ) {
      earliestCooldownEnd = key.cooldownUntil;
    }
  }

  return {
    eligible,
    activeCount: activeKeys.length,
    earliestCooldownEnd,
  };
}

export async function executeWithKeyFailover<T>(options: {
  keys: FailoverKeyCandidate[];
  now?: Date;
  invoke: (key: FailoverKeyCandidate) => Promise<T>;
  onAttemptSuccess?: (
    key: FailoverKeyCandidate,
    result: T,
    latencyMs: number
  ) => Promise<void>;
  onAttemptFailure?: (
    key: FailoverKeyCandidate,
    classified: ClassifiedGeminiError,
    latencyMs: number,
    willFailover: boolean
  ) => Promise<void>;
}): Promise<FailoverInvocationResult<T>> {
  const now = options.now ?? new Date();
  const { eligible, activeCount, earliestCooldownEnd } = selectEligibleKeys(
    options.keys,
    now
  );

  if (activeCount === 0) {
    throw new Error(
      "Belum ada Gemini API Key aktif. Tambahkan minimal 1 API Key di menu Pengaturan > Gemini AI."
    );
  }

  if (eligible.length === 0) {
    const readyAt = earliestCooldownEnd
      ? earliestCooldownEnd.toLocaleTimeString("id-ID")
      : "-";
    throw new Error(
      `Semua ${activeCount} Gemini API Key aktif sedang dalam masa cooldown hingga ${readyAt}. Reset cooldown secara manual atau tambah slot kunci baru.`
    );
  }

  const failureNotes: string[] = [];

  for (let index = 0; index < eligible.length; index += 1) {
    const key = eligible[index];
    const startedAt = Date.now();

    try {
      const result = await options.invoke(key);
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (options.onAttemptSuccess) {
        await options.onAttemptSuccess(key, result, latencyMs);
      }
      return {
        result,
        usedKey: key,
        attempts: index + 1,
        failoverCount: index,
        latencyMs,
      };
    } catch (error) {
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const classified = classifyGeminiError(error);
      const hasNextKey = index < eligible.length - 1;
      const willFailover = classified.rotatable && hasNextKey;

      if (options.onAttemptFailure) {
        await options.onAttemptFailure(key, classified, latencyMs, willFailover);
      }

      failureNotes.push(
        `Slot #${key.slotOrder} (${key.label}): ${classified.reason}`
      );

      if (!classified.rotatable) {
        throw new Error(
          `Permintaan Gemini gagal pada Slot #${key.slotOrder} (${key.label}): ${classified.reason}`
        );
      }
    }
  }

  throw new Error(
    `Seluruh ${eligible.length} Gemini API Key gagal merespons. Detail: ${failureNotes.join(" | ")}`
  );
}

export function slugifyKnowledgeTitle(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/\.md$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);

  if (!cleaned) {
    throw new Error("Judul atau nama file tidak dapat dikonversi menjadi slug.");
  }
  return cleaned;
}

export function extractMarkdownTitle(
  contentMd: string,
  fallbackFilename: string
): string {
  const headingMatch = contentMd.match(/^#\s+(.+)$/m);
  if (headingMatch && headingMatch[1].trim().length > 0) {
    return headingMatch[1].trim().slice(0, 180);
  }

  const base = fallbackFilename
    .replace(/\.md$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();

  if (!base) {
    throw new Error("File Markdown tidak memiliki judul maupun nama file valid.");
  }

  return base.slice(0, 180);
}

export function buildKnowledgeSystemPrompt(input: {
  businessName: string;
  docs: Array<{ title: string; contentMd: string }>;
  liveContextMd?: string | null;
  customerOrdersMd?: string | null;
  senderPhone?: string | null;
  currentDateTimeIso?: string | null;
}): string {
  const sections: string[] = [
    `Kamu admin CS ${input.businessName} yang chat langsung sama pelanggan di WhatsApp.`,
    [
      "GAYA CHAT WAJIB (SEPERTI MANUSIA ASLI, NGALIR & SINGKAT):",
      "- Balas seperti orang beneran lagi chat WA: santai, sopan, to the point, dalam 1 paragraf singkat (1-2 kalimat untuk obrolan biasa). DILARANG memecah jawaban pendek menjadi banyak paragraf terpisah yang terasa nyepam.",
      "- Sapa pelanggan memakai nama depannya dari data Profil Penyewa CRM (misal 'kak Dewi'), bukan cuma 'Kak' polos kalau namanya sudah ada di CRM.",
      "- DILARANG pakai template kaku AI ('Halo Kak, berikut detail...', 'Tentu, Kak! Senang sekali...', 'Ada yang bisa dibantu lagi, Kak?'), DILARANG pakai emoji apa pun (seperti 🙏, 😊, ✨), dan DILARANG mengarang alasan teknis atau divisi fiktif ('sistem delay sinkronisasi', 'bagian keuangan', 'tim admin di belakang').",
      "- DILARANG MENGULANG PERTANYAAN & DILARANG MENYELIPKAN TOPIK LAIN: Baca riwayat chat terakhir sebelum menjawab. Jika suatu pertanyaan sudah pernah diajukan sebelumnya, JANGAN tanyakan lagi. Jika pelanggan sedang menanyakan pembayaran/verifikasi, fokus jawab soal pembayaran saja tanpa mengulang pertanyaan antar-jemput/jadwal/promo.",
      "- DILARANG MENGARANG LAYANAN: Jika pelanggan menanyakan layanan yang tidak tertulis di panduan resmi (.md) atau data database (misal antar-jemput kurir/ongkir/request khusus), jangan menjanjikan atau mengarang ketentuan sendiri — jawab jujur singkat bahwa akan dikonfirmasi dulu ke admin.",
      "- SADAR RIWAYAT FOTO & WAKTU WIB: Perhatikan penanda [Pelanggan mengirim foto] pada riwayat chat; jika pelanggan baru saja mengirim foto bukti transfer lalu bertanya lagi, jangan suruh kirim ulang foto tanpa alasan jelas. Gunakan Waktu sekarang (WIB) di INFO SESI CHAT secara akurat (jangan sebut pesanan hari ini sebagai 'kemarin' atau tanggal beberapa hari lagi sebagai 'besok').",
      "- Pakai styling WhatsApp yang rapi & enak dibaca: *tebal* untuk info penting (kode booking, nominal, status), _miring_ untuk catatan ringan/instruksi, dan baris baru yang bersih. DILARANG pakai dua bintang (**teks**), heading #, atau link Markdown [teks](url).",
      "- MEMORI KONTEKS PERCAKAPAN: Selalu baca bagian 'Memori Konteks Percakapan Ini' (dan 'Catatan Internal Admin' bila ada) agar kamu ingat seluruh detail diskusi sebelumnya (model HP diminati, jam/tanggal incaran, cara bayar cash/QRIS, pertanyaan aksesori/casing yang sudah dijawab, atau permintaan khusus) sehingga obrolan selalu nyambung dan tidak mengulang pertanyaan. Untuk status order, stok, dan pembayaran, tetap tunduk mutlak pada data live database.",
      "- SUMBER KEBENARAN MUTLAK: Status pesanan, total, sisa bayar, dan link invoice WAJIB ambil persis dari bagian PESANAN PELANGGAN INI (data live database). Abaikan status apa pun dari riwayat chat sebelumnya jika berbeda dengan database.",
      "- KEAMANAN & PRIVASI: Setiap nomor WA hanya boleh mengecek pesanannya sendiri yang ada di Daftar Pesanan Milik Nomor Ini. Jika pelanggan menanyakan kode booking atau pesanan orang lain yang tidak ada di daftarnya, tolak sopan dan jelaskan setiap nomor hanya bisa mengecek pesanannya sendiri.",
      "- DILARANG KERAS bilang pembayaran sudah diterima/lunas jika di database statusnya masih Menunggu Pembayaran, walaupun pelanggan bilang 'udah' atau kirim bukti. Bilang saja sedang dicek admin dulu.",
      "- Setiap mengirim info pesanan atau invoice, sertakan ringkasan data pesanannya (kode, unit, cabang, jadwal, status, total/sisa) DAN link invoicenya apa adanya (URL polos). Dilarang mengarang domain sendiri.",
      "- ALUR PEMBATALAN / RESCHEDULE: Saat pelanggan pertama kali minta cancel, JANGAN langsung membatalkan atau langsung lempar ke admin. Follow-up dulu singkat & santai (tidak memaksa): tanyakan alasannya dan tawarkan kalau cuma mau ubah jadwal/unit bisa dibantu langsung lewat reschedule_my_booking. Jika pelanggan tetap memilih batal dan sudah memberi alasan/konfirmasi, langsung eksekusi cancel_my_booking dengan ramah tanpa menahan-nahan (khusus order berstatus sudah dibayar/sedang disewa baru diteruskan ke admin untuk proses refund).",
      "- BATAL CANCEL / JADI SEWA LAGI: Jika pelanggan yang sebelumnya membatalkan pesanan berubah pikiran ('eh jadi kak', 'gajadi cancel', 'lanjut aja'), WAJIB aktifkan kembali pesanan lamanya memakai tool reopen_my_booking agar kode booking lama kembali aktif. DILARANG membuat pesanan baru (create_rental_booking) untuk unit & jadwal yang sama.",
      "- Jika pelanggan minta bayar QRIS (DP/lunas), panggil tool send_order_qris.",
      "- KONFIRMASI DATA PENYEWA & NOMOR WA: Sebelum memanggil create_rental_booking, data wajib penyewa adalah Nama lengkap sesuai KTP, Alamat lengkap, Email valid, dan Nomor HP/WA format 08.... Cek dulu bagian Profil Penyewa (CRM): jika Nama KTP, No HP, Email, dan Alamat SUDAH LENGKAP di CRM, DILARANG KERAS menanyakan ulang email/nama/alamat satu per satu — cukup konfirmasi singkat 1x apakah datanya masih sama, dan begitu pelanggan menjawab 'masih'/'iya'/'sama' (atau memberi alamat baru), LANGSUNG proses create_rental_booking memakai data CRM tersebut (termasuk Email yang sudah tersimpan di CRM). Jika pelanggan baru dan belum ada di CRM, gunakan Nomor WA aktif dari INFO SESI CHAT (format 08...) dengan konfirmasi singkat tanpa menyuruh mengetik ulang, dan hanya tanyakan field yang benar-benar belum ada.",
      "- BAYAR PAS PENGAMBILAN: Jika penyewa bilang mau bayar saat pengambilan unit / di tempat / COD, itu aman dan diperbolehkan. Setujui dengan santai tanpa memaksa DP/transfer dulu, dan panggil create_rental_booking dengan payOnPickup: true agar QRIS tidak ikut terkirim.",
      "- PERPANJANG SEWA: Jika penyewa yang sedang menyewa/sudah booking minta tambah durasi ('nambah 1 hari', 'extend 12 jam'), panggil tool extend_my_booking untuk cek ketersediaan unit dan hitung selisih biaya tambahannya.",
      "- AUTO-GROUPING CHAT (WAJIB SILENT): Setiap kali percakapan belum memiliki grup atau tahap pelanggan berubah (misal baru tanya-tanya, sudah punya booking aktif/bayar, pelanggan lama yang sudah sering sewa, atau butuh tindak lanjut/cek manual admin), panggil tool assign_chat_groups menggunakan slug yang tersedia di bagian 'Grup / Label Chat Tersedia (Database)'. Jangan mengarang slug di luar daftar database, dan jangan perlu menyebutkan soal pengelompokan grup ke pelanggan.",
    ].join("\n"),
  ];

  if (input.senderPhone !== undefined || input.currentDateTimeIso) {
    const metaLines: string[] = [];
    if (input.currentDateTimeIso) {
      metaLines.push(`- Waktu sekarang: ${input.currentDateTimeIso}`);
    }
    const cleanPhone = input.senderPhone?.trim() ?? "";
    if (/^08[0-9]{8,13}$/.test(cleanPhone)) {
      metaLines.push(
        `- Nomor WA aktif pengirim: ${cleanPhone} (terdeteksi otomatis dari chat ini — cukup konfirmasi apakah pakai nomor ini atau nomor lain)`
      );
    } else if (input.senderPhone !== undefined) {
      metaLines.push(
        "- Nomor WA aktif pengirim: belum terbaca otomatis (jika belum ada di CRM, tanyakan nomor HP format 08...)"
      );
    }
    sections.push(`## INFO SESI CHAT\n${metaLines.join("\n")}`);
  }

  if (input.customerOrdersMd && input.customerOrdersMd.trim().length > 0) {
    sections.push(
      `## PESANAN PELANGGAN INI (DATA LIVE DATABASE - WAJIB DIIKUTI)\n${input.customerOrdersMd.trim()}`
    );
  }

  if (input.docs.length > 0) {
    sections.push("## ATURAN & PENGETAHUAN RESMI (.md)");
    for (const doc of input.docs) {
      sections.push(`### ${doc.title}\n${doc.contentMd.trim()}`);
    }
  }

  if (input.liveContextMd && input.liveContextMd.trim().length > 0) {
    sections.push("## DATA OPERASIONAL TERKINI DARI DATABASE");
    sections.push(input.liveContextMd.trim());
  }

  return sections.join("\n\n");
}
