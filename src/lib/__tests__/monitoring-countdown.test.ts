import { describe, expect, it } from "vitest";
import {
  evaluateOrderMonitoringCountdown,
  formatCompactDurationId,
  groupAndSortMonitoringOrders,
} from "../monitoring-countdown";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;

describe("Monitoring countdown formatting and active grouping", () => {
  it("formats compact Indonesian duration strings accurately", () => {
    expect(
      formatCompactDurationId(1 * MONTH + 2 * DAY + 3 * HOUR + 20 * MIN)
    ).toBe("1b 2h 3j 20m");
    expect(formatCompactDurationId(2 * DAY + 5 * HOUR)).toBe("2h 5j");
    expect(formatCompactDurationId(3 * HOUR + 20 * MIN)).toBe("3j 20m");
    expect(formatCompactDurationId(45 * MIN)).toBe("45m");
    expect(formatCompactDurationId(25_000)).toBe("<1m");
  });

  it("evaluates pickup and return countdowns including urgent and overdue states", () => {
    const now = new Date("2026-12-07T12:00:00+07:00").getTime();

    const overdueReturn = evaluateOrderMonitoringCountdown(
      {
        status: { code: "rent" },
        startAt: "2026-12-06T10:00:00+07:00",
        endAt: "2026-12-07T09:40:00+07:00",
      },
      now
    );
    expect(overdueReturn.group).toBe("return");
    expect(overdueReturn.isOverdue).toBe(true);
    expect(overdueReturn.urgency).toBe("overdue");
    expect(overdueReturn.badgeText).toBe("Telat 2j 20m");

    const urgentPickup = evaluateOrderMonitoringCountdown(
      {
        status: { code: "paid" },
        startAt: "2026-12-07T13:15:00+07:00",
        endAt: "2026-12-08T13:15:00+07:00",
      },
      now
    );
    expect(urgentPickup.group).toBe("pickup");
    expect(urgentPickup.isOverdue).toBe(false);
    expect(urgentPickup.urgency).toBe("urgent");
    expect(urgentPickup.badgeText).toBe("Ambil 1j 15m");

    const overduePickup = evaluateOrderMonitoringCountdown(
      {
        status: { code: "pending" },
        startAt: "2026-12-07T11:30:00+07:00",
        endAt: "2026-12-08T11:30:00+07:00",
      },
      now
    );
    expect(overduePickup.group).toBe("pickup");
    expect(overduePickup.isOverdue).toBe(true);
    expect(overduePickup.badgeText).toBe("Lewat 30m");
  });

  it("excludes completed/cancel orders and sorts overdue first within each group", () => {
    const now = new Date("2026-12-07T12:00:00+07:00").getTime();
    const result = groupAndSortMonitoringOrders(
      [
        {
          id: 1,
          status: { code: "completed", isFinal: true },
          startAt: "2026-12-05T10:00:00+07:00",
          endAt: "2026-12-06T10:00:00+07:00",
        },
        {
          id: 2,
          status: { code: "cancel", isFinal: true },
          startAt: "2026-12-07T13:00:00+07:00",
          endAt: "2026-12-08T13:00:00+07:00",
        },
        {
          id: 3,
          status: { code: "rent", isFinal: false },
          startAt: "2026-12-06T10:00:00+07:00",
          endAt: "2026-12-07T18:00:00+07:00",
        },
        {
          id: 4,
          status: { code: "rent", isFinal: false },
          startAt: "2026-12-05T10:00:00+07:00",
          endAt: "2026-12-07T10:00:00+07:00",
        },
        {
          id: 5,
          status: { code: "paid", isFinal: false },
          startAt: "2026-12-08T12:00:00+07:00",
          endAt: "2026-12-09T12:00:00+07:00",
        },
        {
          id: 6,
          status: { code: "pending", isFinal: false },
          startAt: "2026-12-07T11:00:00+07:00",
          endAt: "2026-12-08T11:00:00+07:00",
        },
      ],
      now
    );

    expect(result.returns.map((item) => item.order.id)).toEqual([4, 3]);
    expect(result.pickups.map((item) => item.order.id)).toEqual([6, 5]);
    expect(result.overdueCount).toBe(2);
  });
});
