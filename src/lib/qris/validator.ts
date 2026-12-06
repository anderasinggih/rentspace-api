import { calculateCRC16 } from "./crc16";
import { parseTLV } from "./parser";
import type { ValidationResult } from "./types";

export function validateQRIS(qrisString: string): ValidationResult {
  const errors: string[] = [];

  if (!qrisString || qrisString.trim().length === 0) {
    return { valid: false, errors: ["String QRIS kosong."] };
  }

  const str = qrisString.trim();

  if (!str.startsWith("000201")) {
    errors.push('QRIS wajib diawali Payload Format Indicator "000201".');
  }

  if (str.length < 20) {
    errors.push("String QRIS terlalu pendek.");
    return { valid: false, errors };
  }

  const dataWithoutCRC = str.substring(0, str.length - 4);
  const declaredCRC = str.substring(str.length - 4);
  const calculatedCRC = calculateCRC16(dataWithoutCRC);

  if (declaredCRC.toUpperCase() !== calculatedCRC) {
    errors.push(
      `Checksum CRC tidak cocok: seharusnya ${calculatedCRC}, ditemukan ${declaredCRC.toUpperCase()}.`
    );
  }

  const elements = parseTLV(str);
  if (elements.length === 0) {
    errors.push("Gagal membaca struktur TLV QRIS.");
    return { valid: false, errors };
  }

  const tags = new Set(elements.map((e) => e.tag));
  const requiredTags = [
    { tag: "00", name: "Payload Format Indicator" },
    { tag: "01", name: "Point of Initiation Method" },
    { tag: "52", name: "Merchant Category Code" },
    { tag: "53", name: "Transaction Currency" },
    { tag: "58", name: "Country Code" },
    { tag: "59", name: "Merchant Name" },
    { tag: "60", name: "Merchant City" },
    { tag: "63", name: "CRC" },
  ];

  for (const req of requiredTags) {
    if (!tags.has(req.tag)) {
      errors.push(`Tag wajib ${req.tag} (${req.name}) tidak ditemukan.`);
    }
  }

  const method = elements.find((e) => e.tag === "01");
  if (method && method.value !== "11" && method.value !== "12") {
    errors.push(`Point of Initiation Method tidak valid: "${method.value}".`);
  }

  const hasMerchant = elements.some((e) => {
    const n = Number.parseInt(e.tag, 10);
    return n >= 26 && n <= 51;
  });
  if (!hasMerchant) {
    errors.push("Informasi Merchant Account (tag 26-51) tidak ditemukan.");
  }

  return { valid: errors.length === 0, errors };
}
