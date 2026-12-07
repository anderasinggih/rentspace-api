import { describe, expect, it } from "vitest";
import {
  evaluatePaymentProof,
  parsePaymentProofOcr,
} from "../payment-proof-parser";

describe("OCR Bukti Transfer Parser & Validator", () => {
  const orderCreatedAt = new Date("2026-12-07T00:30:00+07:00");

  it("mem-parse dan meloloskan struk QRIS ShopeePay lunas", () => {
    const rawOcr = [
      "Pembayaran Berhasil",
      "QRIS ShopeePay",
      "Merchant: Amityville",
      "Total Pembayaran",
      "Rp 125.000",
      "Waktu Transaksi: 07 Des 2026 01:15",
      "No. Referensi: 202612070115998877",
    ].join("\n");

    const parsed = parsePaymentProofOcr(rawOcr);
    expect(parsed.referenceId).toBe("202612070115998877");
    expect(parsed.amount).toBe(125000);
    expect(parsed.timestampRaw).toContain("07 Des 2026");
    expect(parsed.detectedNames).toContain("Amityville");
    expect(parsed.looksLikeReceipt).toBe(true);

    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["Amityville", "RentalPlus"],
      isDuplicateReference: false,
    });

    expect(evaluation.verdict).toBe("valid_full");
    expect(evaluation.isValid).toBe(true);
    expect(evaluation.matchedMerchant).toBe("Amityville");
  });

  it("mem-parse struk BCA m-Banking dengan label baris berikutnya untuk DP", () => {
    const rawOcr = [
      "m-Transfer : BERHASIL",
      "07/12/2026 01:20:44",
      "Ke Rekening",
      "1234567890 - RENTALPLUS",
      "Nominal",
      "Rp 75.000,00",
      "Biaya Admin Rp 0",
      "No. Ref",
      "BCA2026120788123",
    ].join("\n");

    const parsed = parsePaymentProofOcr(rawOcr);
    expect(parsed.referenceId).toBe("BCA2026120788123");
    expect(parsed.amount).toBe(75000);
    expect(parsed.parsedDate).not.toBeNull();

    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["RentalPlus", "1234567890"],
      isDuplicateReference: false,
    });

    expect(evaluation.verdict).toBe("valid_dp");
    expect(evaluation.isValid).toBe(true);
  });

  it("menolak bukti transfer jika ID transaksi duplikat", () => {
    const rawOcr = [
      "Transfer Berhasil",
      "Penerima: Amityville",
      "Total Bayar Rp 125.000",
      "07/12/2026 01:18",
      "ID Transaksi: REF9988776655",
    ].join("\n");

    const parsed = parsePaymentProofOcr(rawOcr);
    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["Amityville"],
      isDuplicateReference: true,
    });

    expect(evaluation.verdict).toBe("duplicate_reference");
    expect(evaluation.isValid).toBe(false);
  });

  it("menolak jika nominal di bawah minimal DP", () => {
    const rawOcr = [
      "BRImo Transaksi Sukses",
      "Tujuan: Amityville",
      "Nominal Transfer: Rp 25.000",
      "2026-12-07 01:10:00",
      "RRN: 987654321012",
    ].join("\n");

    const parsed = parsePaymentProofOcr(rawOcr);
    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["Amityville"],
      isDuplicateReference: false,
    });

    expect(evaluation.verdict).toBe("amount_mismatch");
    expect(evaluation.isValid).toBe(false);
  });

  it("menolak jika nama penerima/merchant tidak cocok", () => {
    const rawOcr = [
      "Livin Mandiri Berhasil",
      "Penerima: Toko Sebelah",
      "Total Pembayaran Rp 125.000",
      "07 Des 2026 01:12",
      "No. Referensi: LVN202612071122",
    ].join("\n");

    const parsed = parsePaymentProofOcr(rawOcr);
    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["Amityville", "RentalPlus"],
      isDuplicateReference: false,
    });

    expect(evaluation.verdict).toBe("merchant_mismatch");
    expect(evaluation.isValid).toBe(false);
  });

  it("menolak jika timestamp struk lebih lama dari waktu pembuatan order", () => {
    const rawOcr = [
      "DANA Pembayaran Berhasil",
      "Merchant: Amityville",
      "Total Rp 125.000",
      "06 Des 2026 14:00",
      "Order ID: DANA202612060011",
    ].join("\n");

    const parsed = parsePaymentProofOcr(rawOcr);
    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["Amityville"],
      isDuplicateReference: false,
    });

    expect(evaluation.verdict).toBe("stale_timestamp");
    expect(evaluation.isValid).toBe(false);
  });

  it("menolak foto buram / teks tidak terbaca", () => {
    const parsed = parsePaymentProofOcr("halo selfie biasa");
    const evaluation = evaluatePaymentProof({
      parsed,
      remainingAmount: 125000,
      minDpAmount: 62500,
      orderCreatedAt,
      expectedMerchantTokens: ["Amityville"],
      isDuplicateReference: false,
    });

    expect(evaluation.verdict).toBe("unreadable");
    expect(evaluation.isValid).toBe(false);
  });

  it("mem-parse struk QRIS DANA dengan pemisah bullet/dash/titik dua dan jam 18:12 WIB", () => {
    const eveningOrderAt = new Date("2026-12-07T18:09:48+07:00");
    for (const sep of [" • ", " - ", " : "]) {
      const rawOcr = [
        "18.12 4G",
        "X Detail Transaksi",
        `07 Des 2026${sep}18:12 ID DANA 0882.....7554`,
        "Transaksi berhasil!",
        "Pembayaran ke Amityville",
        "Total Bayar Rp80.000",
        "Metode Pembayaran Saldo DANA",
      ].join("\n");

      const parsed = parsePaymentProofOcr(rawOcr);
      expect(parsed.amount).toBe(80000);
      expect(parsed.hasTimeComponent).toBe(true);
      expect(parsed.hasSuccessSignal).toBe(true);
      expect(parsed.detectedNames).toContain("Amityville");
      expect(parsed.parsedDate?.toISOString()).toBe("2026-12-07T11:12:00.000Z");

      const evaluation = evaluatePaymentProof({
        parsed,
        remainingAmount: 80000,
        minDpAmount: 40000,
        orderCreatedAt: eveningOrderAt,
        expectedMerchantTokens: ["Amityville", "RentalPlus"],
        isDuplicateReference: false,
      });

      expect(evaluation.verdict).toBe("valid_full");
      expect(evaluation.isValid).toBe(true);
      expect(evaluation.matchedMerchant).toBe("Amityville");
    }
  });

  it("meloloskan struk tanpa jam di hari WIB yang sama tetapi menolak tanggal kemarin", () => {
    const eveningOrderAt = new Date("2026-12-07T18:09:48+07:00");
    const sameDayOcr = [
      "Transaksi berhasil!",
      "Pembayaran ke Amityville",
      "Total Bayar Rp80.000",
      "07 Des 2026",
    ].join("\n");

    const parsedToday = parsePaymentProofOcr(sameDayOcr);
    expect(parsedToday.hasTimeComponent).toBe(false);
    const evalToday = evaluatePaymentProof({
      parsed: parsedToday,
      remainingAmount: 80000,
      minDpAmount: 40000,
      orderCreatedAt: eveningOrderAt,
      expectedMerchantTokens: ["Amityville"],
      isDuplicateReference: false,
    });
    expect(evalToday.verdict).toBe("valid_full");
    expect(evalToday.isValid).toBe(true);

    const yesterdayOcr = [
      "Transaksi berhasil!",
      "Pembayaran ke Amityville",
      "Total Bayar Rp80.000",
      "06 Des 2026",
    ].join("\n");
    const parsedYesterday = parsePaymentProofOcr(yesterdayOcr);
    const evalYesterday = evaluatePaymentProof({
      parsed: parsedYesterday,
      remainingAmount: 80000,
      minDpAmount: 40000,
      orderCreatedAt: eveningOrderAt,
      expectedMerchantTokens: ["Amityville"],
      isDuplicateReference: false,
    });
    expect(evalYesterday.verdict).toBe("stale_timestamp");
    expect(evalYesterday.isValid).toBe(false);
  });
});
