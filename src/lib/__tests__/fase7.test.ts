import { describe, expect, it, vi } from "vitest";
import {
  buildKnowledgeSystemPrompt,
  classifyGeminiError,
  executeWithKeyFailover,
  extractMarkdownTitle,
  selectEligibleKeys,
  slugifyKnowledgeTitle,
  type FailoverKeyCandidate,
} from "@/lib/ai-failover";
import { resolveActiveSenderPhone08 } from "@/lib/whatsapp-format";

function makeKey(
  slotOrder: number,
  overrides: Partial<FailoverKeyCandidate> = {}
): FailoverKeyCandidate {
  return {
    id: slotOrder,
    slotOrder,
    label: `Slot ${slotOrder}`,
    apiKey: `AIzaSyTestKey${slotOrder}`,
    isActive: true,
    cooldownUntil: null,
    ...overrides,
  };
}

describe("orkestrator failover 10 kunci Gemini dan knowledge .md Fase 7", () => {
  it("mengklasifikasikan error transien vs non-transien secara ketat", () => {
    const rateLimited = Object.assign(new Error("RESOURCE_EXHAUSTED"), {
      status: 429,
    });
    expect(classifyGeminiError(rateLimited)).toMatchObject({
      rotatable: true,
      statusCode: 429,
    });

    const serverError = Object.assign(new Error("Service unavailable"), {
      status: 503,
    });
    expect(classifyGeminiError(serverError)).toMatchObject({
      rotatable: true,
      statusCode: 503,
    });

    const badRequest = Object.assign(new Error("Model not found"), {
      status: 404,
    });
    expect(classifyGeminiError(badRequest)).toMatchObject({
      rotatable: false,
      cooldownMs: 0,
      statusCode: 404,
    });
  });

  it("menyaring kunci aktif non-cooldown dan mengurutkan berdasarkan slotOrder", () => {
    const now = new Date("2026-12-07T00:00:00Z");
    const keys = [
      makeKey(3),
      makeKey(1, { cooldownUntil: new Date("2026-12-07T00:05:00Z") }),
      makeKey(2, { isActive: false }),
      makeKey(4, { cooldownUntil: new Date("2026-12-06T23:50:00Z") }),
    ];

    const result = selectEligibleKeys(keys, now);
    expect(result.activeCount).toBe(3);
    expect(result.eligible.map((k) => k.slotOrder)).toEqual([3, 4]);
    expect(result.earliestCooldownEnd?.toISOString()).toBe(
      "2026-12-07T00:05:00.000Z"
    );
  });

  it("melakukan failover otomatis ke slot berikutnya saat 429 dan mencatat callback", async () => {
    const onFailure = vi.fn<
      (
        key: FailoverKeyCandidate,
        classified: { rotatable: boolean },
        latencyMs: number,
        willFailover: boolean
      ) => Promise<void>
    >(async () => {});
    const onSuccess = vi.fn(async () => {});

    const execution = await executeWithKeyFailover({
      keys: [makeKey(1), makeKey(2)],
      invoke: async (key) => {
        if (key.slotOrder === 1) {
          throw Object.assign(new Error("Quota exceeded"), { status: 429 });
        }
        return "Halo Kak, unit tersedia!";
      },
      onAttemptFailure: onFailure,
      onAttemptSuccess: onSuccess,
    });

    expect(execution.result).toBe("Halo Kak, unit tersedia!");
    expect(execution.usedKey.slotOrder).toBe(2);
    expect(execution.attempts).toBe(2);
    expect(execution.failoverCount).toBe(1);
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure.mock.calls[0]?.[3]).toBe(true);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("menghentikan eksekusi seketika pada error 400 tanpa failover diam-diam", async () => {
    const invoke = vi.fn(async () => {
      throw Object.assign(new Error("Invalid argument"), { status: 400 });
    });

    await expect(
      executeWithKeyFailover({
        keys: [makeKey(1), makeKey(2)],
        invoke,
      })
    ).rejects.toThrow("Permintaan Gemini gagal pada Slot #1");

    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("mengekstrak judul, slug, dan menyusun system prompt dari dokumen .md", () => {
    expect(
      extractMarkdownTitle("# SOP Layanan Pelanggan\nIsi aturan.", "sop.md")
    ).toBe("SOP Layanan Pelanggan");
    expect(extractMarkdownTitle("Tanpa heading", "aturan-sewa-2026.md")).toBe(
      "aturan sewa 2026"
    );
    expect(slugifyKnowledgeTitle("Aturan Sewa & FAQ.md")).toBe(
      "aturan-sewa-faq"
    );

    const prompt = buildKnowledgeSystemPrompt({
      businessName: "RentalPlus",
      docs: [{ title: "SOP", contentMd: "Wajib KTP asli." }],
      liveContextMd: "- iPhone 15 Pro: Rp150.000",
    });

    expect(prompt).toContain("RentalPlus");
    expect(prompt).toContain("Wajib KTP asli.");
    expect(prompt).toContain("iPhone 15 Pro: Rp150.000");

    const promptWithPhone = buildKnowledgeSystemPrompt({
      businessName: "RentalPlus",
      docs: [],
      senderPhone: "081234567890",
    });
    expect(promptWithPhone).toContain("081234567890");
    expect(promptWithPhone).toContain("terdeteksi otomatis");

    const promptWithLidOnly = buildKnowledgeSystemPrompt({
      businessName: "RentalPlus",
      docs: [],
      senderPhone: null,
    });
    expect(promptWithLidOnly).toContain("belum terbaca otomatis");

    expect(
      resolveActiveSenderPhone08(
        "37538047729773@lid",
        "6281234567890@s.whatsapp.net"
      )
    ).toBe("081234567890");
    expect(resolveActiveSenderPhone08("37538047729773@lid", null)).toBeNull();
    expect(
      resolveActiveSenderPhone08("6285712345678@s.whatsapp.net", null)
    ).toBe("085712345678");
  });
});
