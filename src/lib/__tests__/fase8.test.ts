import { describe, expect, it } from "vitest";
import {
  detectQrisPaymentRequest,
  extractFirstName,
  formatTextForWhatsApp,
  isAdminHandoffRequest,
  isInvoiceLinkRequest,
  isPaymentClaimMessage,
  normalizePhoneTo08,
  parseAdminValidateCommand,
  parseWhatsAppInlineTokens,
  phone08ToWaJid,
  renderReminderTemplate,
  splitForWhatsAppBubbles,
} from "@/lib/whatsapp-format";

describe("format WhatsApp, handoff admin, dan template pengingat Fase 8", () => {
  it("menormalisasi JID dan format 628/+628 ke standar 08...", () => {
    expect(normalizePhoneTo08("6281234567890@s.whatsapp.net")).toBe(
      "081234567890"
    );
    expect(normalizePhoneTo08("+62 812-3456-7890")).toBe("081234567890");
    expect(normalizePhoneTo08("081234567890")).toBe("081234567890");
    expect(normalizePhoneTo08("12345")).toBeNull();
  });

  it("mengonversi nomor 08... menjadi WhatsApp JID dan menolak nomor tidak valid", () => {
    expect(phone08ToWaJid("081234567890")).toBe("6281234567890@s.whatsapp.net");
    expect(phone08ToWaJid("6281234567890@s.whatsapp.net")).toBe(
      "6281234567890@s.whatsapp.net"
    );
    expect(() => phone08ToWaJid("021999999")).toThrow("tidak valid");
  });

  it("merender template pengingat dengan seluruh variabel order", () => {
    const rendered = renderReminderTemplate(
      "Halo {nama}, unit {unit} ({kode}) di {cabang} berakhir pada {selesai}.",
      {
        nama: "Budi Santoso",
        unit: "iPhone 15 Pro (PWT-01)",
        kode: "RP-20261207-AB12",
        cabang: "Cabang Purwokerto",
        selesai: "08 Des 2026, 10.00",
      }
    );

    expect(rendered).toBe(
      "Halo Budi Santoso, unit iPhone 15 Pro (PWT-01) (RP-20261207-AB12) di Cabang Purwokerto berakhir pada 08 Des 2026, 10.00."
    );
  });

  it("mendeteksi kata kunci permintaan ambil alih ke admin", () => {
    expect(isAdminHandoffRequest("admin")).toBe(true);
    expect(isAdminHandoffRequest("Hubungi Admin!")).toBe(true);
    expect(isAdminHandoffRequest("Halo kak mau sewa iPhone")).toBe(false);
  });

  it("mengonversi markdown double asterisk dan link markdown menjadi format WhatsApp bersih", () => {
    const raw =
      "### Ringkasan Order\n- **Kode Booking:** `RP-20261207-B842`\n- __Total:__ **Rp125.000**\n[https://toko.id/invoice/1](https://toko.id/invoice/1)\n\n\nSilakan bayar ya Kak.";
    const formatted = formatTextForWhatsApp(raw);
    expect(formatted).not.toContain("**");
    expect(formatted).not.toContain("](");
    expect(formatted).toContain("*Ringkasan Order*");
    expect(formatted).toContain("*Kode Booking:* `RP-20261207-B842`");
    expect(formatted).toContain("*Total:* *Rp125.000*");
    expect(formatted).toContain("https://toko.id/invoice/1");
  });

  it("mendeteksi permintaan pembayaran QRIS untuk mode lunas dan DP", () => {
    expect(detectQrisPaymentRequest("kirim qrisnya mau byr")).toEqual({
      requested: true,
      paymentMode: "full",
    });
    expect(detectQrisPaymentRequest("mau bayar dp pake qris ya kak")).toEqual({
      requested: true,
      paymentMode: "dp",
    });
    expect(detectQrisPaymentRequest("besok iphone 13 ready gak")).toEqual({
      requested: false,
      paymentMode: "full",
    });
  });

  it("mendeteksi klaim pembayaran pelanggan agar tidak langsung dianggap lunas", () => {
    expect(isPaymentClaimMessage("udah")).toBe(true);
    expect(isPaymentClaimMessage("done ya kak")).toBe(true);
    expect(isPaymentClaimMessage("itu aku batu tf")).toBe(true);
    expect(isPaymentClaimMessage("sudah transfer ya kak")).toBe(true);
    expect(isPaymentClaimMessage("barusan tf qris")).toBe(true);
    expect(isPaymentClaimMessage("halo mau tanya harga")).toBe(false);
  });

  it("mem-parsing perintah /validate admin dengan opsi nominal, dp, metode, dan kode booking", () => {
    expect(parseAdminValidateCommand("/validate")).toEqual({
      isValidateCommand: true,
      bookingCode: null,
      amount: null,
      isDp: false,
      methodHint: null,
    });
    expect(
      parseAdminValidateCommand("/validate RP-20261207-B842 transfer 75000")
    ).toEqual({
      isValidateCommand: true,
      bookingCode: "RP-20261207-B842",
      amount: 75000,
      isDp: false,
      methodHint: "transfer",
    });
    expect(parseAdminValidateCommand("/validate dp")).toEqual({
      isValidateCommand: true,
      bookingCode: null,
      amount: null,
      isDp: true,
      methodHint: null,
    });
    expect(parseAdminValidateCommand("halo kak")).toMatchObject({
      isValidateCommand: false,
    });
  });

  it("mendeteksi permintaan link invoice pelanggan", () => {
    expect(isInvoiceLinkRequest("link invoicenya coba")).toBe(true);
    expect(isInvoiceLinkRequest("kirim invoice kak")).toBe(true);
    expect(isInvoiceLinkRequest("lokasi dimana")).toBe(false);
  });

  it("mengambil nama depan yang rapi dari nama lengkap KTP", () => {
    expect(extractFirstName("dewi puspita sari")).toBe("Dewi");
    expect(extractFirstName("BUDI SANTOSO")).toBe("Budi");
    expect(extractFirstName("")).toBeNull();
  });

  it("menjaga pesan pendek tetap 1 bubble agar tidak nyepam dan memecah pesan panjang maksimal 2 bubble", () => {
    const shortBubbles = splitForWhatsAppBubbles(
      "Paragraf satu.\n\nParagraf dua.\n\nParagraf tiga."
    );
    expect(shortBubbles).toEqual([
      "Paragraf satu.\n\nParagraf dua.\n\nParagraf tiga.",
    ]);

    const longBlock = `${"A".repeat(220)}\n\n${"B".repeat(220)}\n\n${"C".repeat(60)}`;
    const longBubbles = splitForWhatsAppBubbles(longBlock);
    expect(longBubbles).toHaveLength(2);
    expect(longBubbles[0]).toBe("A".repeat(220));
    expect(longBubbles[1]).toBe(`${"B".repeat(220)}\n\n${"C".repeat(60)}`);

    const tokens = parseWhatsAppInlineTokens(
      "Halo *kak Dewi*, _cek_ ~lama~ `RP-123` di https://toko.id/a."
    );
    expect(tokens).toEqual([
      { type: "text", value: "Halo " },
      { type: "bold", value: "kak Dewi" },
      { type: "text", value: ", " },
      { type: "italic", value: "cek" },
      { type: "text", value: " " },
      { type: "strike", value: "lama" },
      { type: "text", value: " " },
      { type: "mono", value: "RP-123" },
      { type: "text", value: " di " },
      { type: "link", value: "https://toko.id/a" },
      { type: "text", value: "." },
    ]);
  });
});
