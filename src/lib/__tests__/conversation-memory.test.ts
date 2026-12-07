import { describe, expect, it } from "vitest";
import {
  buildConversationMemoryCompactionPrompt,
  formatConversationMemoryForPrompt,
  normalizeConversationMemoryNotes,
} from "../conversation-memory";

describe("Conversation Rolling Context Memory", () => {
  it("menormalisasi daftar bullet, menghapus fence/header, dan menduplikasi secara aman", () => {
    const raw = [
      "```markdown",
      "# Memori",
      "Berikut catatan memori:",
      "1. Mau sewa iPhone 12",
      "• Minta siang hari",
      "- Bayar cash",
      "- tanya casing = tersedia",
      "- MAU SEWA IPHONE 12",
      "```",
    ].join("\n");

    expect(normalizeConversationMemoryNotes(raw)).toBe(
      [
        "- Mau sewa iPhone 12",
        "- Minta siang hari",
        "- Bayar cash",
        "- tanya casing = tersedia",
      ].join("\n")
    );
  });

  it("mengembalikan null untuk sentinel kosong dan membatasi jumlah poin serta karakter", () => {
    expect(normalizeConversationMemoryNotes("KOSONG")).toBeNull();
    expect(normalizeConversationMemoryNotes("tidak ada.")).toBeNull();
    expect(normalizeConversationMemoryNotes("   ")).toBeNull();

    const manyLines = Array.from({ length: 20 }, (_, idx) => `- Poin ${idx + 1}`).join("\n");
    const clipped = normalizeConversationMemoryNotes(manyLines, 5, 100);
    expect(clipped?.split("\n")).toHaveLength(5);
  });

  it("menyusun prompt compaction inkremental dengan memori lama dan pesan baru", () => {
    const { systemInstruction, prompt } =
      buildConversationMemoryCompactionPrompt({
        currentMemory: "- Minat unit: iPhone 12\n- Jadwal: pagi hari",
        customerName: "Dewi Puspita Sari",
        newMessages: [
          { senderLabel: "Pelanggan", text: "ubah ke siang hari ya, bayar cash, ada casing?" },
          { senderLabel: "Admin", text: "Siap kak, casing tersedia gratis." },
        ],
      });

    expect(systemInstruction).toContain("maksimal 12 poin");
    expect(systemInstruction).toContain("DILARANG mencatat status pelunasan");
    expect(prompt).toContain("Pelanggan: Dewi Puspita Sari");
    expect(prompt).toContain("- Minat unit: iPhone 12");
    expect(prompt).toContain("[Pelanggan]: ubah ke siang hari ya, bayar cash, ada casing?");
    expect(prompt).toContain("[Admin]: Siap kak, casing tersedia gratis.");
  });

  it("memformat blok Markdown memori percakapan dan catatan internal admin", () => {
    const lines = formatConversationMemoryForPrompt({
      aiMemoryNotes: "- Minat unit: iPhone 12\n- Tanya casing = tersedia",
      adminNotes: "Pelanggan langganan kampus",
    });

    const text = lines.join("\n");
    expect(text).toContain("### Memori Konteks Percakapan Ini");
    expect(text).toContain("- Tanya casing = tersedia");
    expect(text).toContain("### Catatan Internal Admin");
    expect(text).toContain("- Pelanggan langganan kampus");

    expect(
      formatConversationMemoryForPrompt({
        aiMemoryNotes: null,
        adminNotes: "   ",
      })
    ).toEqual([]);
  });
});
