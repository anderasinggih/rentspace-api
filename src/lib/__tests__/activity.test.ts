import { describe, expect, it } from "vitest";
import {
  computeFieldChanges,
  formatActivityValue,
  groupActivitiesByDate,
  parseActivityChangesJson,
  type ActivityFeedItem,
} from "../activity";

describe("Activity audit trail helpers", () => {
  it("computes only changed fields and filters sensitive keys", () => {
    const changes = computeFieldChanges(
      {
        fullNameKtp: "Budi Lama",
        status: "active",
        phone: "081234567890",
        passwordHash: "secret1",
        apiKey: "key1",
      },
      {
        fullNameKtp: "Budi Baru",
        status: "vip",
        phone: "081234567890",
        passwordHash: "secret2",
        apiKey: "key2",
      },
      {
        fullNameKtp: "Nama KTP",
        status: "Status CRM",
        phone: "Nomor HP",
        passwordHash: "Password",
        apiKey: "API Key",
      }
    );

    expect(changes).toEqual([
      {
        field: "fullNameKtp",
        label: "Nama KTP",
        before: "Budi Lama",
        after: "Budi Baru",
      },
      {
        field: "status",
        label: "Status CRM",
        before: "active",
        after: "vip",
      },
    ]);
  });

  it("formats values cleanly and safely parses stored changes JSON", () => {
    expect(formatActivityValue(null)).toBe("-");
    expect(formatActivityValue(true)).toBe("Aktif");
    expect(formatActivityValue(false)).toBe("Nonaktif");
    expect(formatActivityValue(["A", "B"])).toBe("A, B");

    const parsed = parseActivityChangesJson(
      JSON.stringify([
        { field: "status", label: "Status", before: "pending", after: "paid" },
        { field: "secretToken", label: "Token", before: "x", after: "y" },
      ])
    );
    expect(parsed).toEqual([
      { field: "status", label: "Status", before: "pending", after: "paid" },
    ]);
    expect(parseActivityChangesJson("not-json")).toEqual([]);
  });

  it("groups activity items by Hari Ini, Kemarin, and older Indonesian date labels", () => {
    const now = new Date("2026-12-07T15:00:00+07:00");
    const sample: ActivityFeedItem[] = [
      {
        id: 3,
        actorType: "admin",
        actorUserId: 1,
        actorName: "Owner",
        module: "orders",
        action: "order.created",
        entityType: "order",
        entityId: "RP-1",
        entityLabel: "RP-1",
        entityHref: "/orders/RP-1/invoice",
        summary: "Buat order",
        changes: [],
        createdAt: "2026-12-07T10:00:00+07:00",
      },
      {
        id: 2,
        actorType: "ai",
        actorUserId: null,
        actorName: "Gemini AI",
        module: "customers",
        action: "customer.personalization_updated",
        entityType: "customer",
        entityId: "081234567890",
        entityLabel: "Budi",
        entityHref: "/customers/081234567890",
        summary: "Update personalisasi",
        changes: [],
        createdAt: "2026-12-06T18:00:00+07:00",
      },
      {
        id: 1,
        actorType: "system",
        actorUserId: null,
        actorName: "Sistem",
        module: "chat",
        action: "chat.history_synced",
        entityType: "whatsapp",
        entityId: "sync",
        entityLabel: "Live Chat",
        entityHref: "/chat",
        summary: "Sync riwayat",
        changes: [],
        createdAt: "2026-12-04T09:00:00+07:00",
      },
    ];

    const grouped = groupActivitiesByDate(sample, "Asia/Jakarta", now);
    expect(grouped.map((g) => g.dateLabel)).toEqual([
      "Hari Ini",
      "Kemarin",
      expect.stringContaining("Des"),
    ]);
    expect(grouped[0].items).toHaveLength(1);
    expect(grouped[1].items).toHaveLength(1);
    expect(grouped[2].items).toHaveLength(1);
  });
});
