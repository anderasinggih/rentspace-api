export interface ParsedPaymentProof {
  rawText: string;
  referenceId: string | null;
  amount: number | null;
  timestampRaw: string | null;
  parsedDate: Date | null;
  hasTimeComponent: boolean;
  detectedNames: string[];
  hasSuccessSignal: boolean;
  hasFailedSignal: boolean;
  looksLikeReceipt: boolean;
}

export type PaymentProofVerdict =
  | "valid_full"
  | "valid_dp"
  | "duplicate_reference"
  | "amount_mismatch"
  | "merchant_mismatch"
  | "stale_timestamp"
  | "payment_failed"
  | "unreadable";

export interface PaymentProofEvaluation {
  verdict: PaymentProofVerdict;
  isValid: boolean;
  matchedMerchant: string | null;
  reasons: string[];
  parsed: ParsedPaymentProof;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  ags: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

const REF_LABEL_REGEX =
  /(?:no\.?\s*referensi|nomor\s*referensi|no\.?\s*ref|ref\.?\s*no|id\s*transaksi|no\.?\s*transaksi|transaction\s*id|order\s*id|retrieval\s*ref|kode\s*ref|no\.?\s*struk|ref\s*id|\brrn\b|\bref\b)/i;

const NAME_LABEL_REGEX =
  /^(?:nama\s*merchant|nama\s*penerima|penerima|merchant|tujuan|kepada|pembayaran\s*ke|dibayar\s*kepada|dibayar\s*ke|toko|ke|pengirim|dari)\s*[:\-]?\s*(.*)$/i;

const RECEIPT_SIGNAL_REGEX =
  /\b(qris|transfer|pembayaran|transaksi|berhasil|sukses|nominal|total|referensi|rrn|bca|bri|brimo|bni|mandiri|livin|seabank|dana|ovo|gopay|shopeepay|linkaja|merchant)\b/i;

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function cleanRefCandidate(raw: string): string | null {
  const cleaned = raw
    .replace(/^[:#\-\s]+/, "")
    .trim()
    .split(/\s+/)[0]
    ?.replace(/[^a-zA-Z0-9\-_]/g, "");

  if (!cleaned || cleaned.length < 6 || cleaned.length > 48) {
    return null;
  }
  const digitCount = (cleaned.match(/[0-9]/g) ?? []).length;
  if (digitCount < 3) {
    return null;
  }
  return cleaned;
}

function extractReferenceId(lines: string[]): string | null {
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const match = line.match(REF_LABEL_REGEX);
    if (!match || match.index === undefined) {
      continue;
    }

    const afterLabel = line.slice(match.index + match[0].length);
    const inlineCandidate = cleanRefCandidate(afterLabel);
    if (inlineCandidate) {
      return inlineCandidate;
    }

    const nextLine = lines[i + 1];
    if (nextLine) {
      const nextCandidate = cleanRefCandidate(nextLine);
      if (nextCandidate) {
        return nextCandidate;
      }
    }
  }
  return null;
}

function parseCurrencyNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, "");
  const withoutCents = cleaned.replace(/[,.]00$/, "");
  const digitsOnly = withoutCents.replace(/[^0-9]/g, "");
  if (!digitsOnly || digitsOnly.length < 4 || digitsOnly.length > 9) {
    return null;
  }
  const value = Number.parseInt(digitsOnly, 10);
  if (!Number.isSafeInteger(value) || value < 1_000 || value > 100_000_000) {
    return null;
  }
  return value;
}

function extractAmount(lines: string[]): number | null {
  const candidates: Array<{ amount: number; score: number }> = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const prevLine = lines[i - 1] ?? "";
    const lower = line.toLowerCase();
    const prevLower = prevLine.toLowerCase();

    const isNegativeLine =
      /\b(biaya|admin|fee|saldo|balance|diskon|cashback|poin|kembalian)\b/i.test(
        lower
      );
    const isTotalLine =
      /\b(total|bayar|nominal|jumlah|transfer|pembayaran|amount)\b/i.test(
        lower
      ) ||
      /\b(total\s*pembayaran|total\s*bayar|nominal|jumlah\s*transfer)\b/i.test(
        prevLower
      );

    const prefixedMatches = line.matchAll(
      /(?:rp\.?|idr)\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?|[0-9]{4,8})/gi
    );
    for (const m of prefixedMatches) {
      const parsed = parseCurrencyNumber(m[1]);
      if (parsed !== null) {
        let score = 6;
        if (isTotalLine) {
          score += 10;
        }
        if (isNegativeLine) {
          score -= 12;
        }
        candidates.push({ amount: parsed, score });
      }
    }

    if (isTotalLine && !isNegativeLine) {
      const bareMatches = line.matchAll(
        /\b([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?)\b/g
      );
      for (const m of bareMatches) {
        const parsed = parseCurrencyNumber(m[1]);
        if (parsed !== null) {
          candidates.push({ amount: parsed, score: 12 });
        }
      }
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return b.amount - a.amount;
  });

  return candidates[0].amount;
}

function buildWibDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): Date | null {
  if (
    year < 2020 ||
    year > 2099 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}+07:00`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatWibDateKey(date: Date): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function extractTimestamp(rawText: string): {
  timestampRaw: string | null;
  parsedDate: Date | null;
  hasTimeComponent: boolean;
} {
  const sep = String.raw`(?:\s*(?:[,•·▪°\-–—|:\/]|pukul|jam|at)\s*|\s+)`;
  const timePart = String.raw`(?:${sep}([0-2]?[0-9])[:.]([0-5][0-9])(?:[:.]([0-5][0-9]))?)?`;

  const namedDmyRegex = new RegExp(
    String.raw`\b([0-3]?[0-9])\s+([A-Za-z]{3,9})\s+(20[2-9][0-9])${timePart}`,
    "i"
  );
  const namedDmy = rawText.match(namedDmyRegex);
  if (namedDmy) {
    const month = MONTH_MAP[namedDmy[2].toLowerCase()];
    if (month) {
      const hasTime = Boolean(namedDmy[4] && namedDmy[5]);
      const date = buildWibDate(
        Number(namedDmy[3]),
        month,
        Number(namedDmy[1]),
        hasTime ? Number(namedDmy[4]) : 0,
        hasTime ? Number(namedDmy[5]) : 0,
        namedDmy[6] ? Number(namedDmy[6]) : 0
      );
      if (date) {
        return {
          timestampRaw: namedDmy[0].replace(/\s+/g, " ").trim(),
          parsedDate: date,
          hasTimeComponent: hasTime,
        };
      }
    }
  }

  const numericDmyRegex = new RegExp(
    String.raw`\b([0-3]?[0-9])[\/\-]([0-1]?[0-9])[\/\-](20[2-9][0-9])${timePart}`,
    "i"
  );
  const numericDmy = rawText.match(numericDmyRegex);
  if (numericDmy) {
    const hasTime = Boolean(numericDmy[4] && numericDmy[5]);
    const date = buildWibDate(
      Number(numericDmy[3]),
      Number(numericDmy[2]),
      Number(numericDmy[1]),
      hasTime ? Number(numericDmy[4]) : 0,
      hasTime ? Number(numericDmy[5]) : 0,
      numericDmy[6] ? Number(numericDmy[6]) : 0
    );
    if (date) {
      return {
        timestampRaw: numericDmy[0].replace(/\s+/g, " ").trim(),
        parsedDate: date,
        hasTimeComponent: hasTime,
      };
    }
  }

  const numericYmdRegex = new RegExp(
    String.raw`\b(20[2-9][0-9])[\/\-]([0-1]?[0-9])[\/\-]([0-3]?[0-9])(?:[T]|\s*(?:[,•·▪°\-–—|:\/]|pukul|jam|at)\s*|\s+)?(?:([0-2]?[0-9])[:.]([0-5][0-9])(?:[:.]([0-5][0-9]))?)?`,
    "i"
  );
  const numericYmd = rawText.match(numericYmdRegex);
  if (numericYmd) {
    const hasTime = Boolean(numericYmd[4] && numericYmd[5]);
    const date = buildWibDate(
      Number(numericYmd[1]),
      Number(numericYmd[2]),
      Number(numericYmd[3]),
      hasTime ? Number(numericYmd[4]) : 0,
      hasTime ? Number(numericYmd[5]) : 0,
      numericYmd[6] ? Number(numericYmd[6]) : 0
    );
    if (date) {
      return {
        timestampRaw: numericYmd[0].replace(/\s+/g, " ").trim(),
        parsedDate: date,
        hasTimeComponent: hasTime,
      };
    }
  }

  return { timestampRaw: null, parsedDate: null, hasTimeComponent: false };
}

function extractNames(lines: string[]): string[] {
  const names: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(NAME_LABEL_REGEX);
    if (!match) {
      continue;
    }
    let value = (match[1] ?? "").trim();
    if (!value && lines[i + 1]) {
      value = lines[i + 1].trim();
    }
    if (
      value.length >= 3 &&
      value.length <= 80 &&
      /[a-zA-Z]{2,}/.test(value) &&
      !/^(rp|idr)\s*[0-9]/i.test(value)
    ) {
      names.push(value);
    }
  }
  return Array.from(new Set(names));
}

export function parsePaymentProofOcr(rawText: string): ParsedPaymentProof {
  const cleanedRaw = rawText.replace(/\r/g, "").trim();
  const lines = cleanedRaw
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const referenceId = extractReferenceId(lines);
  const amount = extractAmount(lines);
  const { timestampRaw, parsedDate, hasTimeComponent } =
    extractTimestamp(cleanedRaw);
  const detectedNames = extractNames(lines);

  const hasSuccessSignal =
    /\b(berhasil|sukses|success|lunas|terkirim|selesai|completed|paid)\b/i.test(
      cleanedRaw
    );
  const hasFailedSignal = /\b(gagal|failed|ditolak|dibatalkan|expired)\b/i.test(
    cleanedRaw
  );

  let signals = 0;
  if (amount !== null) signals += 1;
  if (referenceId !== null) signals += 1;
  if (timestampRaw !== null) signals += 1;
  if (RECEIPT_SIGNAL_REGEX.test(cleanedRaw)) signals += 1;

  return {
    rawText: cleanedRaw,
    referenceId,
    amount,
    timestampRaw,
    parsedDate,
    hasTimeComponent,
    detectedNames,
    hasSuccessSignal,
    hasFailedSignal,
    looksLikeReceipt: signals >= 2,
  };
}

export function evaluatePaymentProof(input: {
  parsed: ParsedPaymentProof;
  remainingAmount: number;
  minDpAmount: number;
  orderCreatedAt: Date;
  expectedMerchantTokens: string[];
  isDuplicateReference: boolean;
}): PaymentProofEvaluation {
  const { parsed } = input;
  const reasons: string[] = [];

  if (
    parsed.rawText.length < 15 ||
    (!parsed.looksLikeReceipt && parsed.amount === null && !parsed.referenceId)
  ) {
    return {
      verdict: "unreadable",
      isValid: false,
      matchedMerchant: null,
      reasons: [
        "Teks bukti transfer tidak terbaca jelas atau gambar bukan struk pembayaran.",
      ],
      parsed,
    };
  }

  if (parsed.hasFailedSignal && !parsed.hasSuccessSignal) {
    return {
      verdict: "payment_failed",
      isValid: false,
      matchedMerchant: null,
      reasons: ["Struk menunjukkan status transaksi gagal/dibatalkan."],
      parsed,
    };
  }

  if (input.isDuplicateReference && parsed.referenceId) {
    return {
      verdict: "duplicate_reference",
      isValid: false,
      matchedMerchant: null,
      reasons: [
        `ID transaksi ${parsed.referenceId} sudah pernah dipakai pada pembayaran sebelumnya.`,
      ],
      parsed,
    };
  }

  const normalizedCorpus = normalizeToken(
    `${parsed.rawText} ${parsed.detectedNames.join(" ")}`
  );
  let matchedMerchant: string | null = null;
  const cleanExpectedTokens = input.expectedMerchantTokens
    .map((token) => token.trim())
    .filter((token) => normalizeToken(token).length >= 3);

  for (const token of cleanExpectedTokens) {
    if (normalizedCorpus.includes(normalizeToken(token))) {
      matchedMerchant = token;
      break;
    }
  }

  if (parsed.parsedDate) {
    const isStale = parsed.hasTimeComponent
      ? parsed.parsedDate.getTime() <
        input.orderCreatedAt.getTime() - 15 * 60 * 1000
      : formatWibDateKey(parsed.parsedDate) <
        formatWibDateKey(input.orderCreatedAt);
    if (isStale) {
      return {
        verdict: "stale_timestamp",
        isValid: false,
        matchedMerchant,
        reasons: [
          `Waktu transaksi (${parsed.timestampRaw}) lebih lama dari waktu pembuatan pesanan.`,
        ],
        parsed,
      };
    }
  }

  if (cleanExpectedTokens.length > 0 && !matchedMerchant) {
    return {
      verdict: "merchant_mismatch",
      isValid: false,
      matchedMerchant: null,
      reasons: [
        `Nama penerima/merchant pada struk tidak cocok dengan rekening/QRIS resmi (${cleanExpectedTokens.slice(0, 3).join(" / ")}).`,
      ],
      parsed,
    };
  }

  if (parsed.amount === null) {
    return {
      verdict: "amount_mismatch",
      isValid: false,
      matchedMerchant,
      reasons: ["Nominal pembayaran tidak terbaca pada screenshot."],
      parsed,
    };
  }

  if (parsed.amount < input.minDpAmount) {
    return {
      verdict: "amount_mismatch",
      isValid: false,
      matchedMerchant,
      reasons: [
        `Nominal terbaca Rp${parsed.amount.toLocaleString("id-ID")} masih di bawah DP minimal Rp${input.minDpAmount.toLocaleString("id-ID")}.`,
      ],
      parsed,
    };
  }

  if (parsed.amount >= input.remainingAmount) {
    reasons.push("Nominal sesuai pelunasan penuh.");
    return {
      verdict: "valid_full",
      isValid: true,
      matchedMerchant,
      reasons,
      parsed,
    };
  }

  reasons.push("Nominal memenuhi ketentuan DP minimal.");
  return {
    verdict: "valid_dp",
    isValid: true,
    matchedMerchant,
    reasons,
    parsed,
  };
}
