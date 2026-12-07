import { describe, expect, it } from "vitest";
import {
  buildAgreementDocumentNumber,
  buildAgreementPdfFileName,
  computeAgreementVerificationHash,
  parseAgreementClauses,
  parseSignaturePngDataUrl,
  sanitizePdfText,
} from "../agreement";

describe("Rental agreement helpers", () => {
  it("builds official document numbers and PDF filenames from booking codes", () => {
    expect(buildAgreementDocumentNumber("rp-20261207-b842")).toBe(
      "SP/RP-20261207-B842"
    );
    expect(buildAgreementPdfFileName("RP-20261207-B842")).toBe(
      "Surat-Perjanjian-RP-20261207-B842.pdf"
    );
  });

  it("parses multiline clauses cleanly and strips list prefixes", () => {
    const raw = `
      1. Menjaga kondisi unit.
      - Dilarang menggadaikan unit.
      • Mengembalikan tepat waktu.
    `;
    expect(parseAgreementClauses(raw)).toEqual([
      "Menjaga kondisi unit.",
      "Dilarang menggadaikan unit.",
      "Mengembalikan tepat waktu.",
    ]);
  });

  it("sanitizes non-WinAnsi characters safely for PDF rendering", () => {
    expect(sanitizePdfText("Penyewa \u201CBudi\u201D \u2014 Unit \u2022 OK")).toBe(
      'Penyewa "Budi" - Unit - OK'
    );
  });

  it("validates PNG signature data URLs strictly", () => {
    expect(() => parseSignaturePngDataUrl("")).toThrow();
    expect(() =>
      parseSignaturePngDataUrl("data:image/jpeg;base64,/9j/4AAQ")
    ).toThrow();

    const tinyBuf = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(20),
    ]);
    expect(() =>
      parseSignaturePngDataUrl(`data:image/png;base64,${tinyBuf.toString("base64")}`)
    ).toThrow();

    const validPng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(400, 1),
    ]);
    const parsed = parseSignaturePngDataUrl(
      `data:image/png;base64,${validPng.toString("base64")}`
    );
    expect(parsed.length).toBe(408);

    const hashA = computeAgreementVerificationHash({
      documentNumber: "SP/RP-1",
      bookingCode: "RP-1",
      signerName: "Budi",
      customerPhone: "081234567890",
      signedAtIso: "2026-12-07T08:00:00.000Z",
      clausesText: "Poin 1",
      signatureBuffer: parsed,
    });
    const hashB = computeAgreementVerificationHash({
      documentNumber: "SP/RP-1",
      bookingCode: "RP-1",
      signerName: "Budi",
      customerPhone: "081234567890",
      signedAtIso: "2026-12-07T08:00:00.000Z",
      clausesText: "Poin 1",
      signatureBuffer: parsed,
    });
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
    expect(hashA).toBe(hashB);
  });
});
