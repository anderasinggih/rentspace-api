export interface MemoryTranscriptMessage {
  senderLabel: string;
  text: string;
}

const EMPTY_MEMORY_SENTINELS = new Set([
  "kosong",
  "tidak ada",
  "belum ada",
  "none",
  "null",
  "n/a",
  "-",
]);

export function normalizeConversationMemoryNotes(
  rawText: string | null | undefined,
  maxItems = 12,
  maxChars = 900
): string | null {
  if (!rawText) {
    return null;
  }

  const withoutFence = rawText
    .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, "$1")
    .replace(/\r\n/g, "\n")
    .trim();

  if (!withoutFence) {
    return null;
  }

  const lines = withoutFence
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const items: string[] = [];
  const seenKeys = new Set<string>();

  for (const line of lines) {
    if (/^#{1,6}\s+/.test(line)) {
      continue;
    }

    const stripped = line
      .replace(/^(?:[-*•·]+|\d+[.)])\s*/, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!stripped) {
      continue;
    }

    const lower = stripped.toLowerCase().replace(/[.!?:]+$/, "").trim();
    if (EMPTY_MEMORY_SENTINELS.has(lower)) {
      continue;
    }

    if (
      /^(berikut|catatan memori|memori saat ini|daftar poin|ringkasan memori)\b/i.test(
        stripped
      ) &&
      stripped.endsWith(":")
    ) {
      continue;
    }

    const clipped = stripped.slice(0, 140).trim();
    const dedupeKey = clipped.toLowerCase();
    if (seenKeys.has(dedupeKey)) {
      continue;
    }

    seenKeys.add(dedupeKey);
    items.push(clipped);
    if (items.length >= maxItems) {
      break;
    }
  }

  if (items.length === 0) {
    return null;
  }

  const formattedLines: string[] = [];
  let totalLength = 0;

  for (const item of items) {
    const bulletLine = `- ${item}`;
    const nextLength =
      totalLength === 0
        ? bulletLine.length
        : totalLength + 1 + bulletLine.length;
    if (nextLength > maxChars && formattedLines.length > 0) {
      break;
    }
    formattedLines.push(bulletLine);
    totalLength = nextLength;
  }

  return formattedLines.length > 0 ? formattedLines.join("\n") : null;
}

export function buildConversationMemoryCompactionPrompt(input: {
  currentMemory: string | null;
  newMessages: MemoryTranscriptMessage[];
  customerName?: string | null;
}): { systemInstruction: string; prompt: string } {
  const systemInstruction = [
    "Kamu bertugas memperbarui catatan memori konteks percakapan WhatsApp antara pelanggan dan CS rental HP.",
    "Aturan keluaran WAJIB:",
    "- Keluarkan HANYA daftar bullet singkat diawali '- ' (maksimal 12 poin, Bahasa Indonesia ringkas, tanpa judul, tanpa kalimat pengantar/penutup, tanpa emoji).",
    "- Catat fakta penting yang perlu diingat lintas diskusi: model/unit HP yang diminati, cabang, tanggal/jam/durasi yang diinginkan, cara bayar yang dipilih (cash/QRIS/DP), keperluan sewa, permintaan aksesori atau pertanyaan khusus beserta jawabannya (contoh: 'Tanya casing = tersedia', 'Tanya antar ke Jl Sokayasa = menunggu konfirmasi admin'), dan preferensi pelanggan.",
    "- Jika pelanggan mengubah pilihan (misal ganti tipe HP, ganti jam, atau ganti metode bayar), PERBARUI poin lama dengan fakta terbaru agar tidak ada dua informasi bertentangan.",
    "- Hapus poin yang sudah tidak relevan atau dibatalkan.",
    "- DILARANG mencatat status pelunasan/saldo tagihan sebagai kepastian permanen karena status order selalu diambil langsung dari database live.",
    "- Jika benar-benar belum ada fakta penting yang perlu diingat, jawab persis satu kata: KOSONG",
  ].join("\n");

  const transcript = input.newMessages
    .map((msg) => `[${msg.senderLabel}]: ${msg.text}`)
    .join("\n");

  const prompt = [
    input.customerName ? `Pelanggan: ${input.customerName}` : null,
    "Memori Saat Ini:",
    input.currentMemory?.trim() || "(belum ada)",
    "",
    "Pesan Baru:",
    transcript,
    "",
    "Tulis daftar bullet memori terbaru:",
  ]
    .filter((part): part is string => part !== null)
    .join("\n");

  return { systemInstruction, prompt };
}

export function formatConversationMemoryForPrompt(input: {
  aiMemoryNotes: string | null | undefined;
  adminNotes: string | null | undefined;
}): string[] {
  const lines: string[] = [];
  const cleanMemory = input.aiMemoryNotes?.trim() ?? "";
  const cleanAdminNotes = input.adminNotes?.trim() ?? "";

  if (cleanMemory.length > 0) {
    lines.push(
      "",
      "### Memori Konteks Percakapan Ini (Fakta Diskusi Sebelumnya)",
      cleanMemory
    );
  }

  if (cleanAdminNotes.length > 0) {
    lines.push("", "### Catatan Internal Admin", `- ${cleanAdminNotes}`);
  }

  return lines;
}
