import { describe, expect, it } from "vitest";
import {
  aggregatePurposeAnalytics,
  assertCommunicationStyle,
  assertRentalPurposeCode,
  computePrimaryPurposeCode,
  DEFAULT_RENTAL_PURPOSES,
  matchRentalPurposeCode,
} from "../rental-purpose";

describe("Rental purpose & individual personalization helpers", () => {
  it("validates and normalizes rental purpose codes strictly", () => {
    expect(assertRentalPurposeCode("  Konser_2026 ")).toBe("konser_2026");
    expect(assertRentalPurposeCode("backup-kerja")).toBe("backup-kerja");
    expect(() => assertRentalPurposeCode("a")).toThrow();
    expect(() => assertRentalPurposeCode("konser musik")).toThrow();
    expect(() => assertRentalPurposeCode(null)).toThrow();
  });

  it("validates communication styles and handles empty input", () => {
    expect(assertCommunicationStyle(null)).toBeNull();
    expect(assertCommunicationStyle("")).toBeNull();
    expect(assertCommunicationStyle("  Santai ")).toBe("santai");
    expect(assertCommunicationStyle("RINGKAS")).toBe("ringkas");
    expect(() => assertCommunicationStyle("alay")).toThrow();
  });

  it("matches rental purposes by code, label, or keyword while ignoring inactive items", () => {
    const catalog = [
      { code: "konser", label: "Konser / Festival", isActive: true },
      { code: "konten", label: "Konten / Foto-Video", isActive: true },
      { code: "arsip", label: "Arsip Lama", isActive: false },
    ];

    expect(matchRentalPurposeCode("konser", catalog)).toBe("konser");
    expect(matchRentalPurposeCode("Konser / Festival", catalog)).toBe("konser");
    expect(matchRentalPurposeCode("foto-video", catalog)).toBe("konten");
    expect(matchRentalPurposeCode("nonton konser gbk", catalog)).toBe("konser");
    expect(matchRentalPurposeCode("arsip", catalog)).toBeNull();
    expect(matchRentalPurposeCode("", catalog)).toBeNull();
  });

  it("computes primary purpose by frequency with recency tie-breaker and excludes cancelled orders", () => {
    const primaryByFrequency = computePrimaryPurposeCode([
      {
        rentalPurposeCode: "konser",
        createdAt: "2026-12-01T10:00:00Z",
      },
      {
        rentalPurposeCode: "konten",
        createdAt: "2026-12-03T10:00:00Z",
      },
      {
        rentalPurposeCode: "konser",
        createdAt: "2026-12-02T10:00:00Z",
      },
      {
        rentalPurposeCode: "konten",
        createdAt: "2026-12-04T10:00:00Z",
        isCancelled: true,
      },
      {
        rentalPurposeCode: null,
        createdAt: "2026-12-05T10:00:00Z",
      },
    ]);
    expect(primaryByFrequency).toBe("konser");

    const primaryByRecency = computePrimaryPurposeCode([
      {
        rentalPurposeCode: "liburan",
        createdAt: "2026-12-01T10:00:00Z",
      },
      {
        rentalPurposeCode: "wedding",
        createdAt: "2026-12-06T10:00:00Z",
      },
    ]);
    expect(primaryByRecency).toBe("wedding");

    expect(
      computePrimaryPurposeCode([
        {
          rentalPurposeCode: "konser",
          createdAt: "2026-12-01T10:00:00Z",
          isCancelled: true,
        },
      ])
    ).toBeNull();
  });

  it("aggregates purpose analytics with revenue shares, top models, and untagged sorted last", () => {
    const catalog = DEFAULT_RENTAL_PURPOSES.map((item) => ({
      code: item.code,
      label: item.label,
      colorTone: item.colorTone,
    }));

    const result = aggregatePurposeAnalytics(
      [
        {
          purposeCode: "konser",
          revenue: 600_000,
          modelNames: ["Samsung S24 Ultra"],
        },
        {
          purposeCode: "konser",
          revenue: 400_000,
          modelNames: ["Samsung S24 Ultra", "iPhone 15 Pro Max"],
        },
        {
          purposeCode: "konten",
          revenue: 500_000,
          modelNames: ["iPhone 16 Pro Max"],
        },
        {
          purposeCode: null,
          revenue: 500_000,
          modelNames: ["iPhone 15 Pro"],
        },
      ],
      catalog
    );

    expect(result.totalTaggedOrders).toBe(3);
    expect(result.totalUntaggedOrders).toBe(1);
    expect(result.totalRevenue).toBe(2_000_000);
    expect(result.rows.map((row) => row.code)).toEqual([
      "konser",
      "konten",
      "__untagged__",
    ]);

    expect(result.rows[0]).toMatchObject({
      code: "konser",
      label: "Konser / Festival",
      orderCount: 2,
      revenue: 1_000_000,
      sharePercent: 50,
      topModelName: "Samsung S24 Ultra",
    });

    expect(result.rows[2]).toMatchObject({
      code: "__untagged__",
      label: "Belum Dikategorikan",
      orderCount: 1,
      revenue: 500_000,
      sharePercent: 25,
      topModelName: "iPhone 15 Pro",
    });
  });
});
