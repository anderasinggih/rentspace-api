import { describe, expect, it } from "vitest";
import {
  isPayOnPickupOrder,
  shouldAutoCancelPendingOrder,
  shouldTriggerDailyRecap,
} from "../automation-rules";

describe("Automation & Reminder Rules", () => {
  it("mendeteksi order bayar saat pengambilan / COD agar tidak dibatalkan otomatis", () => {
    expect(isPayOnPickupOrder("Bayar saat pengambilan unit")).toBe(true);
    expect(isPayOnPickupOrder("Pelanggan minta bayar di tempat")).toBe(true);
    expect(isPayOnPickupOrder("COD cabang unsoed")).toBe(true);
    expect(isPayOnPickupOrder("Minta warna hitam")).toBe(false);
    expect(isPayOnPickupOrder(null)).toBe(false);
  });

  it("menentukan waktu kirim rekap harian idempotent berdasarkan zona waktu lokal", () => {
    const at2059 = new Date("2026-12-07T20:59:00+07:00");
    const at2105 = new Date("2026-12-07T21:05:00+07:00");

    expect(
      shouldTriggerDailyRecap({
        now: at2059,
        recapHour: 21,
        lastSentDateKey: null,
      })
    ).toEqual({ shouldSend: false, todayDateKey: "2026-12-07" });

    expect(
      shouldTriggerDailyRecap({
        now: at2105,
        recapHour: 21,
        lastSentDateKey: "2026-12-06",
      })
    ).toEqual({ shouldSend: true, todayDateKey: "2026-12-07" });

    expect(
      shouldTriggerDailyRecap({
        now: at2105,
        recapHour: 21,
        lastSentDateKey: "2026-12-07",
      })
    ).toEqual({ shouldSend: false, todayDateKey: "2026-12-07" });
  });

  it("hanya membatalkan otomatis order pending non-COD tanpa pembayaran yang melewati batas jam", () => {
    const createdAt = new Date("2026-12-07T10:00:00+07:00");
    const after4Hours = new Date("2026-12-07T14:05:00+07:00");
    const after2Hours = new Date("2026-12-07T12:00:00+07:00");

    expect(
      shouldAutoCancelPendingOrder({
        createdAt,
        now: after4Hours,
        timeoutHours: 3,
        paidAmount: 0,
        notes: null,
      })
    ).toBe(true);

    expect(
      shouldAutoCancelPendingOrder({
        createdAt,
        now: after2Hours,
        timeoutHours: 3,
        paidAmount: 0,
        notes: null,
      })
    ).toBe(false);

    expect(
      shouldAutoCancelPendingOrder({
        createdAt,
        now: after4Hours,
        timeoutHours: 3,
        paidAmount: 0,
        notes: "Bayar saat pengambilan unit",
      })
    ).toBe(false);

    expect(
      shouldAutoCancelPendingOrder({
        createdAt,
        now: after4Hours,
        timeoutHours: 3,
        paidAmount: 50000,
        notes: null,
      })
    ).toBe(false);

    expect(
      shouldAutoCancelPendingOrder({
        createdAt,
        now: after4Hours,
        timeoutHours: 0,
        paidAmount: 0,
        notes: null,
      })
    ).toBe(false);
  });
});
