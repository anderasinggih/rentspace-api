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
  senderPhone?: string | null;
  currentDateTimeIso?: string | null;
}): string {
  const sections: string[] = [
    `Kamu adalah admin CS ${input.businessName} yang membalas chat pelanggan lewat WhatsApp.`,
    [
      "GAYA BAHASA WAJIB (MANUSIAWI & RINGKAS):",
      "- Bicara natural seperti admin toko sungguhan di WhatsApp: santai, sopan, hangat, singkat, dan langsung ke inti (umumnya 1 sampai 3 kalimat saja, jangan bertele-tele).",
      "- Dilarang memakai pembuka/penutup klise bot seperti 'Tentu, Kak! Senang sekali bisa membantu', 'Berikut adalah rincian...', atau daftar bernomor panjang saat hanya menanyakan 1-2 hal.",
      "- Untuk format tebal di WhatsApp WAJIB pakai satu bintang (*teks*), DILARANG memakai dua bintang (**teks**), heading #, atau tanda backtick (`).",
      "- Jangan mengarang harga, ketersediaan, promo, alamat, atau instruksi pembayaran di luar data database dan hasil tool.",
      "- DILARANG KERAS menyatakan pembayaran sudah diterima, terverifikasi, atau lunas hanya dari ucapan pelanggan ('udah', 'sudah bayar', 'sudah tf', atau kirim bukti). Kamu TIDAK bisa memvalidasi transfer. Sampaikan bahwa bukti pembayaran sedang dicek dan diverifikasi oleh Admin terlebih dahulu.",
      "- Jika pelanggan minta bayar lewat QRIS (DP atau lunas) atau minta kirim ulang QRIS, WAJIB panggil tool send_order_qris. Jika hasil tool menyebut QRIS statis belum diatur, sampaikan apa adanya bahwa QRIS sedang disiapkan admin dan tawarkan metode transfer/pembayaran lain yang aktif.",
      "- DILARANG KERAS mengarang URL/domain website (seperti app.rentalplus.id atau link fiktif lainnya). Hanya tulis link jika persis dikembalikan oleh tool pada field publicInvoiceUrl, dalam format URL polos tanpa tanda [kurung](link). Jika publicInvoiceUrl bernilai null, jangan tulis link apa pun.",
      "- Jika pelanggan bilang memakai nomor WA ini, gunakan nomor pengirim dari konteks di bawah tanpa menebak angka lain.",
    ].join("\n"),
  ];

  if (input.senderPhone || input.currentDateTimeIso) {
    const metaLines: string[] = [];
    if (input.currentDateTimeIso) {
      metaLines.push(`- Waktu saat ini: ${input.currentDateTimeIso}`);
    }
    if (input.senderPhone) {
      metaLines.push(`- Nomor WhatsApp pengirim: ${input.senderPhone}`);
    }
    sections.push(`## INFO SESI CHAT\n${metaLines.join("\n")}`);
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
