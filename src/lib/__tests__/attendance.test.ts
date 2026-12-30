import { describe, expect, it } from "vitest";
import {
  assertTimeHm,
  computeWorkMinutes,
  evaluateClockInStatus,
  formatMinutesCompact,
  getLocalDateAndMinutes,
} from "../attendance";

describe("Employee attendance pure helpers", () => {
  it("validates HH:mm time strings strictly", () => {
    expect(assertTimeHm("09:00", "Jam masuk")).toBe("09:00");
    expect(assertTimeHm(" 23:59 ", "Jam pulang")).toBe("23:59");
    expect(() => assertTimeHm("24:00", "Jam")).toThrow();
    expect(() => assertTimeHm("9:00", "Jam")).toThrow();
    expect(() => assertTimeHm("abc", "Jam")).toThrow();
  });

  it("extracts local date, weekday, and minutes in Asia/Jakarta", () => {
    const dt = new Date("2026-12-30T02:15:00.000Z");
    const local = getLocalDateAndMinutes(dt, "Asia/Jakarta");
    expect(local.workDate).toBe("2026-12-30");
    expect(local.monthKey).toBe("2026-12");
    expect(local.dayOfWeek).toBe(3);
    expect(local.minutesOfDay).toBe(9 * 60 + 15);
  });

  it("evaluates on_time, late, and off_schedule accurately", () => {
    expect(
      evaluateClockInStatus({
        minutesOfDay: 9 * 60 + 10,
        schedule: { startTime: "09:00", isOff: false, toleranceMinutes: 15 },
      })
    ).toEqual({ status: "on_time", lateMinutes: 0 });

    expect(
      evaluateClockInStatus({
        minutesOfDay: 9 * 60 + 22,
        schedule: { startTime: "09:00", isOff: false, toleranceMinutes: 15 },
      })
    ).toEqual({ status: "late", lateMinutes: 22 });

    expect(
      evaluateClockInStatus({
        minutesOfDay: 10 * 60,
        schedule: { startTime: "09:00", isOff: true, toleranceMinutes: 15 },
      })
    ).toEqual({ status: "off_schedule", lateMinutes: 0 });

    expect(
      evaluateClockInStatus({
        minutesOfDay: 10 * 60,
        schedule: null,
      })
    ).toEqual({ status: "off_schedule", lateMinutes: 0 });
  });

  it("computes and formats work duration", () => {
    const start = new Date("2026-12-30T02:00:00.000Z");
    const end = new Date("2026-12-30T10:15:00.000Z");
    const mins = computeWorkMinutes(start, end);
    expect(mins).toBe(495);
    expect(formatMinutesCompact(mins)).toBe("8j 15m");
    expect(formatMinutesCompact(45)).toBe("45m");
    expect(formatMinutesCompact(120)).toBe("2j");
  });
});
