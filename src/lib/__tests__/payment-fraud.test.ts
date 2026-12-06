import { describe, expect, it } from "vitest";
import {
  hammingDistanceHex64,
  scorePaymentProofFraud,
} from "../payment-fraud-scorer";

describe("Payment Proof Fraud Risk Scorer", () => {
  const now = new Date("2026-12-07T03:00:00+07:00");

  it("menghitung jarak Hamming 64-bit hex secara akurat", () => {
    expect(hammingDistanceHex64("0000000000000000", "0000000000000000")).toBe(
      0
    );
    expect(hammingDistanceHex64("0000000000000000", "000000000000000f")).toBe(
      4
    );
    expect(hammingDistanceHex64("ffffffffffffffff", "0000000000000000")).toBe(
      64
    );
    expect(hammingDistanceHex64("invalid", "0000000000000000")).toBe(64);
  });

  it("memberi skor 0 (low) untuk bukti transfer asli tanpa anomali", () => {
    const result = scorePaymentProofFraud({
      forensics: {
        dHash: "a1b2c3d4e5f60718",
        width: 1080,
        height: 2340,
        format: "jpeg",
        fileSize: 185000,
        detectedEditorTags: [],
        backgroundPatchAnomaly: false,
        maxPatchDelta: 6,
        avgWordConfidence: 88,
        nominalWordConfidence: 91,
      },
      parsedDate: new Date("2026-12-07T02:58:00+07:00"),
      ocrConfidence: 88,
      existingHashes: [
        { hash: "0000000000000000", bookingCode: "RP-20261206-AAAA" },
      ],
      now,
    });

    expect(result.score).toBe(0);
    expect(result.level).toBe("low");
    expect(result.flags).toHaveLength(0);
    expect(result.matchedDuplicateHash).toBeNull();
  });

  it("menandai high risk saat dHash hampir identik (indikasi crop/pakai ulang)", () => {
    const result = scorePaymentProofFraud({
      forensics: {
        dHash: "a1b2c3d4e5f60718",
        width: 1080,
        height: 1920,
        detectedEditorTags: [],
        backgroundPatchAnomaly: false,
      },
      parsedDate: new Date("2026-12-07T02:55:00+07:00"),
      ocrConfidence: 85,
      existingHashes: [
        { hash: "a1b2c3d4e5f60719", bookingCode: "RP-20261207-OLD1" },
      ],
      now,
    });

    expect(result.level).toBe("high");
    expect(result.score).toBeGreaterThanOrEqual(65);
    expect(result.flags.some((f) => f.code === "near_duplicate_image")).toBe(
      true
    );
    expect(result.matchedBookingCode).toBe("RP-20261207-OLD1");
    expect(result.minHammingDistance).toBe(1);
  });

  it("menandai high risk saat terdeteksi metadata software editor", () => {
    const result = scorePaymentProofFraud({
      forensics: {
        dHash: "1122334455667788",
        width: 1080,
        height: 1920,
        detectedEditorTags: ["Canva", "Adobe Photoshop"],
        backgroundPatchAnomaly: false,
      },
      parsedDate: new Date("2026-12-07T02:55:00+07:00"),
      ocrConfidence: 90,
      existingHashes: [],
      now,
    });

    expect(result.level).toBe("high");
    expect(result.score).toBe(55);
    expect(result.flags[0]?.code).toBe("editor_software_detected");
    expect(result.flags[0]?.reason).toContain("Canva");
  });

  it("menandai medium risk saat latar nominal ditempel/ditimpa", () => {
    const result = scorePaymentProofFraud({
      forensics: {
        dHash: "9988776655443322",
        width: 1080,
        height: 2400,
        detectedEditorTags: [],
        backgroundPatchAnomaly: true,
        maxPatchDelta: 42,
      },
      parsedDate: new Date("2026-12-07T02:56:00+07:00"),
      ocrConfidence: 82,
      existingHashes: [],
      now,
    });

    expect(result.level).toBe("medium");
    expect(result.score).toBe(35);
    expect(result.flags[0]?.code).toBe("background_patch_anomaly");
  });

  it("menandai medium risk saat timestamp struk berada di masa depan", () => {
    const result = scorePaymentProofFraud({
      forensics: {
        dHash: "1234567890abcdef",
        width: 1080,
        height: 2400,
        detectedEditorTags: [],
        backgroundPatchAnomaly: false,
      },
      parsedDate: new Date("2026-12-07T04:10:00+07:00"),
      ocrConfidence: 84,
      existingHashes: [],
      now,
    });

    expect(result.level).toBe("medium");
    expect(result.score).toBe(45);
    expect(result.flags[0]?.code).toBe("future_timestamp");
  });

  it("mengakumulasi skor ke high saat resolusi kecil dan ketajaman area nominal turun drastis", () => {
    const result = scorePaymentProofFraud({
      forensics: {
        dHash: "fedcba0987654321",
        width: 180,
        height: 320,
        detectedEditorTags: [],
        backgroundPatchAnomaly: false,
        avgWordConfidence: 85,
        nominalWordConfidence: 42,
      },
      parsedDate: new Date("2026-12-07T02:59:00+07:00"),
      ocrConfidence: 60,
      existingHashes: [],
      now,
    });

    expect(result.level).toBe("high");
    expect(result.score).toBe(50);
    expect(result.flags.map((f) => f.code)).toEqual([
      "suspicious_resolution",
      "nominal_confidence_drop",
    ]);
  });
});
