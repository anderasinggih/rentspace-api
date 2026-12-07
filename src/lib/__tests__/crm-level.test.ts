import { describe, expect, it } from "vitest";
import {
  assertCrmStatusCode,
  assertCrmStatusTone,
  buildDefaultProgressiveCrmLevels,
  DEFAULT_CRM_STATUSES,
  resolveCustomerLevel,
  validateCrmLevelRules,
} from "../crm-level";

describe("CRM levels 1-100 and dynamic status rules", () => {
  it("generates 100 progressive levels with exact Level 1-4 anchors", () => {
    const levels = buildDefaultProgressiveCrmLevels(100);
    expect(levels).toHaveLength(100);
    expect(levels[0]).toMatchObject({
      levelNumber: 1,
      minSpent: 100_000,
      maxSpent: 500_000,
    });
    expect(levels[1]).toMatchObject({
      levelNumber: 2,
      minSpent: 500_000,
      maxSpent: 1_300_000,
    });
    expect(levels[2]).toMatchObject({
      levelNumber: 3,
      minSpent: 1_300_000,
      maxSpent: 2_000_000,
    });
    expect(levels[3]).toMatchObject({
      levelNumber: 4,
      minSpent: 2_000_000,
      maxSpent: 3_000_000,
    });
    expect(levels[99]?.levelNumber).toBe(100);
    expect(levels[99]?.maxSpent).toBeNull();
    expect(() => validateCrmLevelRules(levels)).not.toThrow();
  });

  it("resolves customer level and progress accurately across boundaries", () => {
    const levels = buildDefaultProgressiveCrmLevels(100);

    const unranked = resolveCustomerLevel(50_000, levels);
    expect(unranked.levelNumber).toBeNull();
    expect(unranked.nextLevelNumber).toBe(1);
    expect(unranked.remainingToNext).toBe(50_000);
    expect(unranked.progressPercent).toBe(50);

    const lv1Start = resolveCustomerLevel(100_000, levels);
    expect(lv1Start.levelNumber).toBe(1);
    expect(lv1Start.nextLevelNumber).toBe(2);
    expect(lv1Start.remainingToNext).toBe(400_000);

    const lv2Start = resolveCustomerLevel(500_000, levels);
    expect(lv2Start.levelNumber).toBe(2);
    expect(lv2Start.nextLevelNumber).toBe(3);

    const lv3Start = resolveCustomerLevel(1_300_000, levels);
    expect(lv3Start.levelNumber).toBe(3);

    const lv4Start = resolveCustomerLevel(2_000_000, levels);
    expect(lv4Start.levelNumber).toBe(4);

    const topLevel = resolveCustomerLevel(999_000_000, levels);
    expect(topLevel.levelNumber).toBe(100);
    expect(topLevel.nextLevelNumber).toBeNull();
    expect(topLevel.remainingToNext).toBe(0);
    expect(topLevel.progressPercent).toBe(100);
  });

  it("rejects overlapping, duplicate, or malformed CRM level rules", () => {
    expect(() =>
      validateCrmLevelRules([
        { levelNumber: 1, name: "Lv 1", minSpent: 100_000, maxSpent: 600_000, isActive: true },
        { levelNumber: 2, name: "Lv 2", minSpent: 500_000, maxSpent: null, isActive: true },
      ])
    ).toThrow();

    expect(() =>
      validateCrmLevelRules([
        { levelNumber: 1, name: "Lv 1", minSpent: 500_000, maxSpent: 500_000, isActive: true },
      ])
    ).toThrow();

    expect(() =>
      validateCrmLevelRules([
        { levelNumber: 1, name: "Lv 1", minSpent: 100_000, maxSpent: null, isActive: true },
        { levelNumber: 2, name: "Lv 2", minSpent: 500_000, maxSpent: null, isActive: true },
      ])
    ).toThrow();

    expect(() =>
      validateCrmLevelRules([
        { levelNumber: 1, name: "A", minSpent: 100_000, maxSpent: 500_000, isActive: true },
        { levelNumber: 1, name: "B", minSpent: 500_000, maxSpent: null, isActive: true },
      ])
    ).toThrow();
  });

  it("validates CRM status codes, tones, and default status list", () => {
    expect(assertCrmStatusCode("VIP_Gold")).toBe("vip_gold");
    expect(() => assertCrmStatusCode("x")).toThrow();
    expect(() => assertCrmStatusCode("bad status")).toThrow();

    expect(assertCrmStatusTone("emerald")).toBe("emerald");
    expect(() => assertCrmStatusTone("neon-pink")).toThrow();

    expect(DEFAULT_CRM_STATUSES.some((s) => s.isDefault)).toBe(true);
    expect(DEFAULT_CRM_STATUSES.some((s) => s.blocksBooking)).toBe(true);
  });
});
