import { describe, expect, it } from "vitest";
import { formatFinanceLedgerCsv } from "@/lib/finance-csv";
import {
  buildPublicInvoicePath,
  createInvoiceShareToken,
  verifyInvoiceShareToken,
} from "@/lib/invoice-token";
import {
  convertQRIS,
  generateDynamicQrisDataUrl,
  parseQRIS,
  validateQRIS,
} from "@/lib/qris";
import { calculateCRC16 } from "@/lib/qris/crc16";

function buildValidStaticQris(): string {
  const merchantField = "0014ID.CO.QRIS.WWW0115ID10200000000010303UMI";
  const body =
    "000201" +
    "010211" +
    `26${String(merchantField.length).padStart(2, "0")}${merchantField}` +
    "52045499" +
    "5303360" +
    "5802ID" +
    "5910RENTALPLUS" +
    "6010PURWOKERTO" +
    "6304";
  return `${body}${calculateCRC16(body)}`;
}

describe("modul QRIS dinamis dan ekspor kas Fase 6", () => {
  it("memvalidasi QRIS statis dan menolak checksum tidak cocok", () => {
    const valid = buildValidStaticQris();
    expect(validateQRIS(valid)).toEqual({ valid: true, errors: [] });

    const broken = `${valid.slice(0, -4)}FFFF`;
    const brokenResult = validateQRIS(broken);
    expect(brokenResult.valid).toBe(false);
    expect(brokenResult.errors[0]).toContain("Checksum CRC tidak cocok");
  });

  it("mengonversi QRIS statis menjadi dinamis dengan nominal & CRC baru", () => {
    const staticQris = buildValidStaticQris();
    const dynamicQris = convertQRIS(staticQris, { amount: 150000 });

    expect(validateQRIS(dynamicQris).valid).toBe(true);
    const parsed = parseQRIS(dynamicQris);
    expect(parsed.method).toBe("dynamic");
    expect(parsed.amount).toBe("150000");
    expect(parsed.merchantName).toBe("RENTALPLUS");
    expect(parsed.merchantCity).toBe("PURWOKERTO");
  });

  it("menghasilkan data URL QR image untuk QRIS dinamis", async () => {
    const staticQris = buildValidStaticQris();
    const generated = await generateDynamicQrisDataUrl(staticQris, 225000);

    expect(generated.merchantName).toBe("RENTALPLUS");
    expect(validateQRIS(generated.dynamicPayload).valid).toBe(true);
    expect(generated.dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("memformat ekspor CSV kas cabang dan meng-escape tanda kutip serta koma", () => {
    const csv = formatFinanceLedgerCsv([
      {
        id: 10,
        transactionDate: "2026-12-07T10:00:00.000Z",
        branchName: "Cabang Purwokerto",
        categoryName: "Pendapatan Sewa",
        direction: "income",
        amount: 250000,
        description: 'Pelunasan "iPhone 15 Pro", 24 jam',
        bookingCode: "RP-20261207-AB12",
        isSystemGenerated: true,
      },
    ]);

    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "ID,Tanggal,Cabang,Kategori,Arus,Nominal,Sumber,Kode Booking,Keterangan"
    );
    expect(lines[1]).toContain("Pemasukan");
    expect(lines[1]).toContain('"Pelunasan ""iPhone 15 Pro"", 24 jam"');
  });

  it("membuat dan memverifikasi token tautan invoice publik bertanda tangan HMAC", () => {
    const secret = "test-invoice-signing-secret";
    const token = createInvoiceShareToken("RP-20261207-B842", secret);

    expect(token).toHaveLength(20);
    expect(verifyInvoiceShareToken("RP-20261207-B842", token, secret)).toBe(
      true
    );
    expect(verifyInvoiceShareToken("RP-20261207-B842", "tampered", secret)).toBe(
      false
    );
    expect(verifyInvoiceShareToken("RP-20261207-XXXX", token, secret)).toBe(
      false
    );
    expect(buildPublicInvoicePath("RP-20261207-B842", token)).toBe(
      `/invoice/RP-20261207-B842?t=${token}`
    );
  });
});
