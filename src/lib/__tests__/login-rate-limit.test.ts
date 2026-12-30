import { describe, expect, it } from "vitest";
import {
  assertLoginRateAllowed,
  clearLoginFailures,
  recordLoginFailure,
} from "../login-rate-limit";

describe("Login rate limiter", () => {
  it("blocks after 10 failures within window and resets after window or success", () => {
    const key = "127.0.0.1:tester";
    const t0 = 1_700_000_000_000;
    clearLoginFailures(key);

    for (let i = 0; i < 9; i += 1) {
      recordLoginFailure(key, t0 + i * 1000);
      expect(() => assertLoginRateAllowed(key, t0 + i * 1000)).not.toThrow();
    }

    recordLoginFailure(key, t0 + 10_000);
    expect(() => assertLoginRateAllowed(key, t0 + 11_000)).toThrow(
      /Terlalu banyak/
    );

    expect(() =>
      assertLoginRateAllowed(key, t0 + 16 * 60 * 1000)
    ).not.toThrow();

    recordLoginFailure(key, t0 + 20 * 60 * 1000);
    clearLoginFailures(key);
    expect(() =>
      assertLoginRateAllowed(key, t0 + 20 * 60 * 1000)
    ).not.toThrow();
  });
});
