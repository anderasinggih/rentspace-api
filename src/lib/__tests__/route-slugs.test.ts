import { describe, expect, it } from "vitest";
import {
  getChatContactSlug,
  getChatProfileHref,
  getChatThreadHref,
  getCustomerProfileHref,
  getOrderInvoiceHref,
  isLegacyNumericId,
  isWaGroupJid,
} from "../route-slugs";

describe("Human-readable URL route slug helpers", () => {
  it("builds clean customer, order invoice, and chat hrefs", () => {
    expect(getCustomerProfileHref("081234567890")).toBe(
      "/customers/081234567890"
    );
    expect(getOrderInvoiceHref("RP-20261207-B842")).toBe(
      "/orders/RP-20261207-B842/invoice"
    );
    expect(
      getChatThreadHref({
        phone: "081229509087",
        waJid: "37538047729773@lid",
      })
    ).toBe("/chat/081229509087");
    expect(
      getChatThreadHref(
        {
          phone: "081229509087",
          waJid: "37538047729773@lid",
        },
        42
      )
    ).toBe("/chat/081229509087?messageId=42");
    expect(
      getChatProfileHref({
        phone: "081229509087",
        waJid: "37538047729773@lid",
      })
    ).toBe("/chat/081229509087/profile");
  });

  it("handles LID-only contacts and WhatsApp groups cleanly", () => {
    expect(
      getChatContactSlug({
        phone: "37538047729773",
        waJid: "37538047729773@lid",
      })
    ).toBe("lid-37538047729773");

    expect(
      getChatContactSlug({
        phone: "120363123456789012",
        waJid: "120363123456789012@g.us",
      })
    ).toBe("group-120363123456789012");

    expect(isWaGroupJid("120363123456789012@g.us")).toBe(true);
    expect(isWaGroupJid("6281234567890@s.whatsapp.net")).toBe(false);
  });

  it("distinguishes legacy numeric IDs from Indonesian phone numbers and codes", () => {
    expect(isLegacyNumericId("3")).toBe(true);
    expect(isLegacyNumericId("1245")).toBe(true);
    expect(isLegacyNumericId("081234567890")).toBe(false);
    expect(isLegacyNumericId("6281234567890")).toBe(false);
    expect(isLegacyNumericId("RP-20261207-B842")).toBe(false);
    expect(isLegacyNumericId("group-120363")).toBe(false);
  });
});
