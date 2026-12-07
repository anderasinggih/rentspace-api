import crypto from "node:crypto";

export interface AgreementSummaryView {
  id: number;
  documentNumber: string;
  signerName: string;
  signedAt: string;
  verificationHash: string;
  waSentAt: string | null;
  waSendError: string | null;
  pdfFileName: string;
}

export function buildAgreementDocumentNumber(bookingCode: string): string {
  const clean = bookingCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `SP/${clean}`;
}

export function buildAgreementPdfFileName(bookingCode: string): string {
  const clean = bookingCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  return `Surat-Perjanjian-${clean}.pdf`;
}

export function parseAgreementClauses(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim())
    .filter((line) => line.length > 0);
}

export function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, "");
}

export function parseSignaturePngDataUrl(raw: unknown): Buffer {
  if (typeof raw !== "string") {
    throw new Error("Tanda tangan wajib diisi.");
  }
  const trimmed = raw.trim();
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
  if (!match) {
    throw new Error("Format tanda tangan harus berupa gambar PNG yang valid.");
  }
  const buffer = Buffer.from(match[1].replace(/\s+/g, ""), "base64");
  if (buffer.length < 300) {
    throw new Error(
      "Tanda tangan terlalu kosong. Mohon goreskan tanda tangan Anda pada kotak yang tersedia."
    );
  }
  if (buffer.length > 2 * 1024 * 1024) {
    throw new Error("Ukuran gambar tanda tangan melebihi batas 2 MB.");
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buffer.subarray(0, 8).equals(pngMagic)) {
    throw new Error("Data tanda tangan bukan file PNG yang sah.");
  }
  return buffer;
}

export function computeAgreementVerificationHash(input: {
  documentNumber: string;
  bookingCode: string;
  signerName: string;
  customerPhone: string;
  signedAtIso: string;
  clausesText: string;
  signatureBuffer: Buffer;
}): string {
  const hash = crypto.createHash("sha256");
  hash.update(input.documentNumber);
  hash.update("|");
  hash.update(input.bookingCode);
  hash.update("|");
  hash.update(input.signerName);
  hash.update("|");
  hash.update(input.customerPhone);
  hash.update("|");
  hash.update(input.signedAtIso);
  hash.update("|");
  hash.update(input.clausesText);
  hash.update("|");
  hash.update(input.signatureBuffer);
  return hash.digest("hex");
}
