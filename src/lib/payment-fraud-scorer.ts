export interface PaymentProofForensicsInput {
  dHash?: string | null;
  width?: number | null;
  height?: number | null;
  format?: string | null;
  fileSize?: number | null;
  detectedEditorTags?: string[];
  backgroundPatchAnomaly?: boolean;
  maxPatchDelta?: number;
  avgWordConfidence?: number | null;
  nominalWordConfidence?: number | null;
}

export interface FraudRiskFlag {
  code:
    | "near_duplicate_image"
    | "similar_image"
    | "editor_software_detected"
    | "background_patch_anomaly"
    | "future_timestamp"
    | "suspicious_resolution"
    | "low_ocr_confidence"
    | "nominal_confidence_drop";
  weight: number;
  reason: string;
}

export type FraudRiskLevel = "low" | "medium" | "high";

export interface PaymentFraudScoreResult {
  score: number;
  level: FraudRiskLevel;
  flags: FraudRiskFlag[];
  matchedDuplicateHash: string | null;
  matchedBookingCode: string | null;
  minHammingDistance: number | null;
}

const HEX64_PATTERN = /^[0-9a-f]{16}$/;

export function hammingDistanceHex64(a: string, b: string): number {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!HEX64_PATTERN.test(normA) || !HEX64_PATTERN.test(normB)) {
    return 64;
  }

  let diff = BigInt(`0x${normA}`) ^ BigInt(`0x${normB}`);
  let bits = 0;
  while (diff > BigInt(0)) {
    diff &= diff - BigInt(1);
    bits += 1;
  }
  return bits;
}

export function scorePaymentProofFraud(input: {
  forensics: PaymentProofForensicsInput | null;
  parsedDate: Date | null;
  hasTimeComponent?: boolean;
  ocrConfidence: number;
  existingHashes: Array<{ hash: string; bookingCode?: string | null }>;
  now?: Date;
}): PaymentFraudScoreResult {
  const flags: FraudRiskFlag[] = [];
  const forensics = input.forensics;
  const refNow = input.now ?? new Date();

  let matchedDuplicateHash: string | null = null;
  let matchedBookingCode: string | null = null;
  let minHammingDistance: number | null = null;

  const candidateHash = forensics?.dHash?.trim().toLowerCase() ?? "";
  if (HEX64_PATTERN.test(candidateHash) && input.existingHashes.length > 0) {
    let bestDistance = 64;
    let bestHash: string | null = null;
    let bestBookingCode: string | null = null;

    for (const item of input.existingHashes) {
      const existingHex = item.hash.trim().toLowerCase();
      if (!HEX64_PATTERN.test(existingHex)) {
        continue;
      }
      const dist = hammingDistanceHex64(candidateHash, existingHex);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestHash = existingHex;
        bestBookingCode = item.bookingCode ?? null;
      }
    }

    if (bestHash !== null) {
      minHammingDistance = bestDistance;
      if (bestDistance <= 6) {
        matchedDuplicateHash = bestHash;
        matchedBookingCode = bestBookingCode;
        const refLabel = bestBookingCode ? ` (${bestBookingCode})` : "";
        flags.push({
          code: "near_duplicate_image",
          weight: 65,
          reason: `Foto sangat mirip dengan bukti transfer sebelumnya${refLabel} (indikasi crop/pakai ulang)`,
        });
      } else if (bestDistance <= 10) {
        matchedDuplicateHash = bestHash;
        matchedBookingCode = bestBookingCode;
        const refLabel = bestBookingCode ? ` (${bestBookingCode})` : "";
        flags.push({
          code: "similar_image",
          weight: 35,
          reason: `Kemiripan visual tinggi dengan bukti transfer sebelumnya${refLabel}`,
        });
      }
    }
  }

  const editorTags = Array.isArray(forensics?.detectedEditorTags)
    ? forensics.detectedEditorTags
        .map((tag) => String(tag).trim())
        .filter((tag) => tag.length > 0)
    : [];
  if (editorTags.length > 0) {
    flags.push({
      code: "editor_software_detected",
      weight: 55,
      reason: `Terdeteksi jejak software editor: ${editorTags.join(", ")}`,
    });
  }

  if (forensics?.backgroundPatchAnomaly === true) {
    flags.push({
      code: "background_patch_anomaly",
      weight: 35,
      reason:
        "Perbedaan warna latar mencolok di sekitar angka nominal (indikasi timpaan teks)",
    });
  }

  const checkFutureTimestamp = input.hasTimeComponent !== false;
  if (
    checkFutureTimestamp &&
    input.parsedDate !== null &&
    input.parsedDate.getTime() > refNow.getTime() + 5 * 60 * 1000
  ) {
    flags.push({
      code: "future_timestamp",
      weight: 45,
      reason: "Waktu pada struk berada di masa depan",
    });
  }

  const width = typeof forensics?.width === "number" ? forensics.width : 0;
  const height = typeof forensics?.height === "number" ? forensics.height : 0;
  if (width > 0 && height > 0 && (width < 220 || height < 220)) {
    flags.push({
      code: "suspicious_resolution",
      weight: 25,
      reason: `Resolusi gambar terlalu kecil untuk screenshot asli (${width}x${height})`,
    });
  }

  if (input.ocrConfidence > 0 && input.ocrConfidence < 45) {
    flags.push({
      code: "low_ocr_confidence",
      weight: 20,
      reason: `Kualitas teks gambar rendah/buram (${Math.round(input.ocrConfidence)}%)`,
    });
  }

  const avgConf = forensics?.avgWordConfidence ?? null;
  const nomConf = forensics?.nominalWordConfidence ?? null;
  if (
    typeof avgConf === "number" &&
    typeof nomConf === "number" &&
    avgConf - nomConf >= 28 &&
    nomConf < 55
  ) {
    flags.push({
      code: "nominal_confidence_drop",
      weight: 25,
      reason:
        "Ketajaman teks di area nominal jauh lebih rendah dari area lain",
    });
  }

  const rawScore = flags.reduce((sum, item) => sum + item.weight, 0);
  const score = Math.min(100, rawScore);
  const level: FraudRiskLevel =
    score >= 50 ? "high" : score >= 25 ? "medium" : "low";

  return {
    score,
    level,
    flags,
    matchedDuplicateHash,
    matchedBookingCode,
    minHammingDistance,
  };
}
