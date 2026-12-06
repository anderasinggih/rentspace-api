import { describe, expect, it } from "vitest";
import { formatDateTimeId, formatRupiah } from "@/lib/format";

describe("format utilitas Fase 3", () => {
  it("memformat nominal rupiah tanpa desimal", () => {
    const formatted = formatRupiah(125000).replace(/\u00a0/g, " ");
    expect(formatted).toContain("125.000");
  });

  it("memformat tanggal dan jam ke lokal Indonesia", () => {
    const formatted = formatDateTimeId("2026-12-06T10:30:00.000Z");
    expect(formatted).toContain("2026");
  });
});
