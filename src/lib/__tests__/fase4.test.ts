import { describe, expect, it } from "vitest";
import { evaluatePromoDiscount, type PromoRuleInput } from "@/lib/promo-engine";

function makePromo(overrides: Partial<PromoRuleInput> = {}): PromoRuleInput {
  return {
    id: 1,
    code: "HEMAT10",
    name: "Diskon 10%",
    discountType: "percent",
    discountValue: 10,
    minOrderAmount: 100000,
    minDurationHours: 24,
    maxDiscountAmount: 50000,
    usageLimit: 10,
    usageCount: 2,
    startsAt: new Date("2026-01-01T00:00:00Z"),
    endsAt: new Date("2026-12-31T23:59:59Z"),
    isActive: true,
    ...overrides,
  };
}

describe("promo engine relasional & snapshot Fase 4", () => {
  it("menghitung diskon persentase dengan batas maksimal dan menghasilkan snapshot", () => {
    const result = evaluatePromoDiscount(makePromo(), [], {
      subtotalAmount: 800000,
      durationHours: 72,
      branchId: 1,
      unitModelIds: [1],
      now: new Date("2026-06-01T12:00:00Z"),
    });
    expect(result.discountAmount).toBe(50000);
    expect(result.promoCodeSnapshot).toBe("HEMAT10");
    expect(result.discountTypeSnapshot).toBe("percent");
    expect(result.discountValueSnapshot).toBe(10);
  });

  it("menghitung diskon nominal tetap tidak melebihi subtotal", () => {
    const result = evaluatePromoDiscount(
      makePromo({
        code: "POTONG150K",
        discountType: "fixed",
        discountValue: 150000,
        maxDiscountAmount: null,
      }),
      [],
      {
        subtotalAmount: 120000,
        durationHours: 24,
        branchId: 1,
        unitModelIds: [1],
        now: new Date("2026-06-01T12:00:00Z"),
      }
    );
    expect(result.discountAmount).toBe(120000);
  });

  it("menolak voucher bila kuota habis, nonaktif, durasi kurang, atau di luar scope cabang", () => {
    expect(() =>
      evaluatePromoDiscount(makePromo({ usageCount: 10 }), [], {
        subtotalAmount: 200000,
        durationHours: 24,
        branchId: 1,
        unitModelIds: [1],
        now: new Date("2026-06-01T12:00:00Z"),
      })
    ).toThrow();

    expect(() =>
      evaluatePromoDiscount(makePromo({ isActive: false }), [], {
        subtotalAmount: 200000,
        durationHours: 24,
        branchId: 1,
        unitModelIds: [1],
        now: new Date("2026-06-01T12:00:00Z"),
      })
    ).toThrow();

    expect(() =>
      evaluatePromoDiscount(makePromo(), [], {
        subtotalAmount: 200000,
        durationHours: 12,
        branchId: 1,
        unitModelIds: [1],
        now: new Date("2026-06-01T12:00:00Z"),
      })
    ).toThrow();

    expect(() =>
      evaluatePromoDiscount(
        makePromo(),
        [{ branchId: 2, unitModelId: null }],
        {
          subtotalAmount: 200000,
          durationHours: 24,
          branchId: 1,
          unitModelIds: [1],
          now: new Date("2026-06-01T12:00:00Z"),
        }
      )
    ).toThrow();
  });
});
