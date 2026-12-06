import { describe, expect, it } from "vitest";
import {
  matchChatGroupLabels,
  mergeChatGroupLabelIds,
  type ChatGroupLabelOption,
} from "../chat-grouping";

describe("AI Chat Auto-Grouping Matcher", () => {
  const available: ChatGroupLabelOption[] = [
    { id: 1, name: "Prospek", slug: "prospek" },
    { id: 2, name: "Booking Aktif", slug: "booking-aktif" },
    { id: 3, name: "Pelanggan Tetap", slug: "pelanggan-tetap" },
    { id: 4, name: "Butuh Follow-Up", slug: "butuh-follow-up" },
  ];

  it("mencocokkan grup berdasarkan slug maupun nama secara case-insensitive", () => {
    const result = matchChatGroupLabels(available, [
      "booking-aktif",
      "Butuh Follow-Up",
      "PROSPEK",
    ]);

    expect(result.matched.map((item) => item.id)).toEqual([2, 4, 1]);
    expect(result.unmatched).toEqual([]);
  });

  it("melakukan deduplikasi saat slug dan nama grup yang sama dikirim bersamaan", () => {
    const result = matchChatGroupLabels(available, [
      "pelanggan-tetap",
      "Pelanggan Tetap",
    ]);

    expect(result.matched).toHaveLength(1);
    expect(result.matched[0]?.id).toBe(3);
  });

  it("memisahkan grup yang tidak ada di database ke daftar unmatched", () => {
    const result = matchChatGroupLabels(available, [
      "prospek",
      "grup-khayalan",
    ]);

    expect(result.matched.map((item) => item.slug)).toEqual(["prospek"]);
    expect(result.unmatched).toEqual(["grup-khayalan"]);
  });

  it("menggabungkan ID label sesuai mode replace, add, dan remove", () => {
    expect(mergeChatGroupLabelIds([1, 4], [2], "replace")).toEqual([2]);
    expect(mergeChatGroupLabelIds([1], [2, 1, 3], "add")).toEqual([1, 2, 3]);
    expect(mergeChatGroupLabelIds([1, 2, 4], [4], "remove")).toEqual([1, 2]);
  });
});
