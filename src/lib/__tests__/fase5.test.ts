import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));

import { computeLatePenalty } from "@/lib/penalty";
import { hasTimeOverlap } from "@/services/availability.service";
import { calculateTierPriceForHours } from "@/services/order.service";

describe("logika jadwal, harga, dan denda Fase 5", () => {
  it("mendeteksi bentrok jadwal secara presisi dan mengizinkan batas persis", () => {
    const aStart = new Date("2026-12-07T08:00:00Z");
    const aEnd = new Date("2026-12-08T08:00:00Z");
    const bStartOverlap = new Date("2026-12-08T07:00:00Z");
    const bEndOverlap = new Date("2026-12-09T07:00:00Z");
    const bStartExact = new Date("2026-12-08T08:00:00Z");

    expect(hasTimeOverlap(aStart, aEnd, bStartOverlap, bEndOverlap)).toBe(true);
    expect(hasTimeOverlap(aStart, aEnd, bStartExact, bEndOverlap)).toBe(false);
  });

  it("memilih paket harga cabang spesifik di atas harga global dan menghitung durasi custom", () => {
    const tiers = [
      { id: 1, branchId: null, durationHours: 24, price: 120000, isActive: true },
      { id: 2, branchId: 2, durationHours: 24, price: 144000, isActive: true },
    ];
    expect(calculateTierPriceForHours(tiers, 1, 24)).toEqual({
      pricingTierId: 1,
      unitPrice: 120000,
    });
    expect(calculateTierPriceForHours(tiers, 2, 24)).toEqual({
      pricingTierId: 2,
      unitPrice: 144000,
    });
    expect(calculateTierPriceForHours(tiers, 1, 36)).toEqual({
      pricingTierId: 1,
      unitPrice: 180000,
    });
  });

  it("menghitung denda keterlambatan setelah dikurangi toleransi menit", () => {
    const end = new Date("2026-12-08T10:00:00Z");

    const withinTolerance = computeLatePenalty({
      scheduledEndAt: end,
      returnedAt: new Date("2026-12-08T10:45:00Z"),
      toleranceMinutes: 60,
      feePerHour: 15000,
    });
    expect(withinTolerance.penaltyAmount).toBe(0);

    const overTolerance = computeLatePenalty({
      scheduledEndAt: end,
      returnedAt: new Date("2026-12-08T12:15:00Z"),
      toleranceMinutes: 60,
      feePerHour: 15000,
    });
    expect(overTolerance.lateMinutes).toBe(135);
    expect(overTolerance.billableHours).toBe(2);
    expect(overTolerance.penaltyAmount).toBe(30000);
  });
});
