import { describe, expect, it } from "vitest";
import {
  buildCanonicalUrl,
  buildLocalBusinessJsonLd,
  buildProductJsonLd,
  buildWhatsAppOrderUrl,
  formatDurationLabelId,
  slugifySeo,
} from "../seo";

describe("SEO & Public Catalog Helpers", () => {
  it("menghasilkan slug URL SEO yang bersih dan deterministik", () => {
    expect(slugifySeo("iPhone 15 Pro")).toBe("iphone-15-pro");
    expect(slugifySeo("Cabang Purwokerto (Ledug)")).toBe(
      "cabang-purwokerto-ledug"
    );
    expect(slugifySeo("  iPhone 11 Pro Max  ")).toBe("iphone-11-pro-max");
  });

  it("membentuk tautan WhatsApp wa.me dengan nomor 62 dan pesan ter-encode", () => {
    const url = buildWhatsAppOrderUrl(
      "0881010229772",
      "Halo rentspace, mau sewa iPhone 15 Pro"
    );
    expect(url).toBe(
      "https://wa.me/62881010229772?text=Halo%20rentspace%2C%20mau%20sewa%20iPhone%2015%20Pro"
    );
  });

  it("memformat durasi sewa ke label Indonesia yang rapi", () => {
    expect(formatDurationLabelId(12)).toBe("12 Jam");
    expect(formatDurationLabelId(24)).toBe("24 Jam (1 Hari)");
    expect(formatDurationLabelId(72)).toBe("3 Hari (72 Jam)");
  });

  it("membentuk canonical URL dan JSON-LD Product serta LocalBusiness dengan benar", () => {
    expect(buildCanonicalUrl("https://rentspace.id/", "/")).toBe(
      "https://rentspace.id"
    );
    expect(
      buildCanonicalUrl("https://rentspace.id/", "/katalog/iphone-15-pro")
    ).toBe("https://rentspace.id/katalog/iphone-15-pro");

    const business = buildLocalBusinessJsonLd({
      name: "rentspace",
      description: "Sewa iPhone Purwokerto",
      url: "https://rentspace.id",
      telephone: "0881010229772",
      address: "Jl. Wijaya Kusuma 2",
      city: "Purwokerto",
      priceRange: "Mulai Rp 75.000",
    });
    expect(business["@type"]).toBe("LocalBusiness");
    expect(business.name).toBe("rentspace");

    const product = buildProductJsonLd({
      name: "Sewa iPhone 15 Pro 256 GB",
      brand: "Apple",
      description: "Sewa iPhone 15 Pro di Purwokerto",
      url: "https://rentspace.id/katalog/iphone-15-pro",
      lowPrice: 135000,
      highPrice: 600000,
      offerCount: 3,
      available: true,
    });
    expect(product["@type"]).toBe("Product");
    expect(
      (product.offers as { availability: string }).availability
    ).toBe("https://schema.org/InStock");
  });
});
