import { describe, expect, it } from "vitest";
import {
  computeTakeoverDeadline,
  isHumanTakeoverExpired,
  parseTakeoverTimeoutMinutes,
} from "../takeover";

describe("AI human takeover auto-resume helpers", () => {
  it("parses valid non-negative minute settings and rejects invalid values", () => {
    expect(parseTakeoverTimeoutMinutes("2")).toBe(2);
    expect(parseTakeoverTimeoutMinutes("0")).toBe(0);
    expect(() => parseTakeoverTimeoutMinutes("-1")).toThrow();
    expect(() => parseTakeoverTimeoutMinutes("abc")).toThrow();
    expect(() => parseTakeoverTimeoutMinutes("")).toThrow();
  });

  it("computes exact deadline for 2 minutes and disables when 0", () => {
    const now = new Date("2026-12-07T03:00:00.000Z");
    const deadline = computeTakeoverDeadline(now, 2);
    expect(deadline?.toISOString()).toBe("2026-12-07T03:02:00.000Z");
    expect(computeTakeoverDeadline(now, 0)).toBeNull();
  });

  it("detects expiration accurately once idle duration reaches deadline", () => {
    const deadline = new Date("2026-12-07T03:02:00.000Z");
    expect(
      isHumanTakeoverExpired(
        "human_takeover",
        deadline,
        new Date("2026-12-07T03:01:59.000Z")
      )
    ).toBe(false);
    expect(
      isHumanTakeoverExpired(
        "human_takeover",
        deadline,
        new Date("2026-12-07T03:02:00.000Z")
      )
    ).toBe(true);
    expect(
      isHumanTakeoverExpired(
        "human_takeover",
        null,
        new Date("2026-12-07T04:00:00.000Z")
      )
    ).toBe(false);
    expect(
      isHumanTakeoverExpired(
        "ai_auto",
        deadline,
        new Date("2026-12-07T04:00:00.000Z")
      )
    ).toBe(false);
  });
});
