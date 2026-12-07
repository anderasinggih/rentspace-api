import "server-only";
import { asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, orders, paymentMethods, payments } from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import {
  scorePaymentProofFraud,
  type PaymentFraudScoreResult,
  type PaymentProofForensicsInput,
} from "@/lib/payment-fraud-scorer";
import {
  evaluatePaymentProof,
  parsePaymentProofOcr,
  type PaymentProofEvaluation,
} from "@/lib/payment-proof-parser";
import { extractFirstName } from "@/lib/whatsapp-format";
import { getOrderInvoiceData } from "./invoice.service";
import { validatePaymentProcess } from "./order-process.service";
import { getStaticQrisInfo } from "./qris-settings.service";
import { sendGroupNotification } from "./wa-notification.service";

export interface PaymentProofProcessResult {
  evaluation: PaymentProofEvaluation;
  fraudResult: PaymentFraudScoreResult;
  autoValidated: boolean;
  heldByFraudRisk: boolean;
  heldByMaxAmount: boolean;
  aiPromptPayload: string;
  fallbackReplyText: string;
}

function collectMerchantTokens(input: {
  staticQrisMerchant: string | null;
  businessName: string | null;
  accountInfos: string[];
}): string[] {
  const tokens: string[] = [];

  if (input.staticQrisMerchant?.trim()) {
    tokens.push(input.staticQrisMerchant.trim());
    for (const part of input.staticQrisMerchant.trim().split(/\s+/)) {
      if (part.length >= 4) {
        tokens.push(part);
      }
    }
  }

  if (input.businessName?.trim()) {
    tokens.push(input.businessName.trim());
  }

  for (const info of input.accountInfos) {
    const acctNumbers = info.match(/[0-9]{6,20}/g);
    if (acctNumbers) {
      for (const num of acctNumbers) {
        tokens.push(num);
      }
    }
    const anMatch = info.match(/a\.?n\.?\s+([a-zA-Z0-9\s]{3,40})/i);
    if (anMatch && anMatch[1].trim().length >= 3) {
      tokens.push(anMatch[1].trim());
    }
  }

  return Array.from(new Set(tokens));
}

function verdictLabelId(verdict: PaymentProofEvaluation["verdict"]): string {
  switch (verdict) {
    case "valid_full":
      return "COCOK (LUNAS)";
    case "valid_dp":
      return "COCOK (DP)";
    case "duplicate_reference":
      return "DITOLAK (ID DUPLIKAT)";
    case "amount_mismatch":
      return "DITOLAK (NOMINAL TIDAK SESUAI)";
    case "merchant_mismatch":
      return "DITOLAK (PENERIMA TIDAK COCOK)";
    case "stale_timestamp":
      return "DITOLAK (TANGGAL LAMA)";
    case "payment_failed":
      return "DITOLAK (TRANSAKSI GAGAL)";
    default:
      return "TIDAK TERBACA / BURAM";
  }
}

export async function processIncomingPaymentProofOcr(input: {
  order: {
    id: number;
    bookingCode: string;
    totalAmount: number;
    paidAmount: number;
    createdAt: Date;
    customer: { fullNameKtp: string; phone: string };
  };
  ocrText: string;
  ocrConfidence: number;
  forensics?: PaymentProofForensicsInput | null;
  caption: string;
  requestOrigin?: string | null;
}): Promise<PaymentProofProcessResult> {
  const parsed = parsePaymentProofOcr(input.ocrText);

  const [settingRows, activeMethods, staticQris, recentProofRows] =
    await Promise.all([
      db
        .select({
          key: appSettings.settingKey,
          value: appSettings.value,
        })
        .from(appSettings)
        .where(
          inArray(appSettings.settingKey, [
            "min_dp_percent",
            "ocr_auto_validate_payment",
            "ocr_auto_validate_max_amount",
            "business_name",
          ])
        ),
      db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.isActive, true))
        .orderBy(asc(paymentMethods.sortOrder)),
      getStaticQrisInfo().catch(() => null),
      db
        .select({
          hash: payments.proofImageHash,
          bookingCode: orders.bookingCode,
        })
        .from(payments)
        .innerJoin(orders, eq(payments.orderId, orders.id))
        .where(isNotNull(payments.proofImageHash))
        .orderBy(desc(payments.id))
        .limit(200),
    ]);

  const settingMap = new Map(settingRows.map((row) => [row.key, row.value]));
  const minDpPercentRaw = Number.parseInt(
    settingMap.get("min_dp_percent") ?? "50",
    10
  );
  const minDpPercent =
    Number.isInteger(minDpPercentRaw) && minDpPercentRaw > 0
      ? minDpPercentRaw
      : 50;
  const autoValidateEnabled =
    settingMap.get("ocr_auto_validate_payment") === "1";

  const maxAutoAmountRaw = settingMap.get("ocr_auto_validate_max_amount");
  if (maxAutoAmountRaw === undefined) {
    throw new Error(
      "Pengaturan ocr_auto_validate_max_amount belum tersedia di database."
    );
  }
  const maxAutoAmount = Number.parseInt(maxAutoAmountRaw, 10);
  if (!Number.isInteger(maxAutoAmount) || maxAutoAmount < 0) {
    throw new Error(
      "Pengaturan ocr_auto_validate_max_amount harus berupa angka bulat >= 0."
    );
  }

  const remainingAmount = Math.max(
    0,
    input.order.totalAmount - input.order.paidAmount
  );
  const minDpAmount = Math.min(
    remainingAmount,
    Math.ceil((input.order.totalAmount * minDpPercent) / 100)
  );

  let isDuplicateReference = false;
  if (parsed.referenceId) {
    const [existingRef] = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.referenceNumber, parsed.referenceId))
      .limit(1);
    isDuplicateReference = Boolean(existingRef);
  }

  const expectedMerchantTokens = collectMerchantTokens({
    staticQrisMerchant: staticQris?.merchantName ?? null,
    businessName: settingMap.get("business_name") ?? null,
    accountInfos: activeMethods.map((m) => m.accountInfo),
  });

  const evaluation = evaluatePaymentProof({
    parsed,
    remainingAmount,
    minDpAmount,
    orderCreatedAt: input.order.createdAt,
    expectedMerchantTokens,
    isDuplicateReference,
  });

  const existingHashes = recentProofRows
    .filter((row): row is { hash: string; bookingCode: string } =>
      Boolean(row.hash)
    )
    .map((row) => ({
      hash: row.hash,
      bookingCode: row.bookingCode,
    }));

  const fraudResult = scorePaymentProofFraud({
    forensics: input.forensics ?? null,
    parsedDate: parsed.parsedDate,
    hasTimeComponent: parsed.hasTimeComponent,
    ocrConfidence: input.ocrConfidence,
    existingHashes,
  });

  const heldByFraudRisk = fraudResult.level !== "low";
  const heldByMaxAmount =
    autoValidateEnabled &&
    evaluation.isValid &&
    parsed.amount !== null &&
    maxAutoAmount > 0 &&
    parsed.amount > maxAutoAmount;

  let autoValidated = false;
  let updatedInvoiceUrl: string | null = null;
  let validatedAmount = 0;

  const hasStrongReceiptWithoutRef =
    parsed.referenceId === null &&
    parsed.hasSuccessSignal &&
    parsed.parsedDate !== null &&
    parsed.hasTimeComponent &&
    evaluation.matchedMerchant !== null &&
    Boolean(input.forensics?.dHash) &&
    input.ocrConfidence >= 60;

  let effectiveReferenceId = parsed.referenceId;
  if (hasStrongReceiptWithoutRef && input.forensics?.dHash) {
    const candidateHashRef = `OCR-${input.forensics.dHash.slice(0, 12).toUpperCase()}`;
    const [existingHashRef] = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.referenceNumber, candidateHashRef))
      .limit(1);
    if (!existingHashRef) {
      effectiveReferenceId = candidateHashRef;
    }
  }

  if (
    autoValidateEnabled &&
    evaluation.isValid &&
    !heldByFraudRisk &&
    !heldByMaxAmount &&
    parsed.amount !== null &&
    effectiveReferenceId !== null &&
    activeMethods.length > 0
  ) {
    const qrisMethod =
      activeMethods.find((m) => m.code.toLowerCase() === "qris") ??
      activeMethods[0];
    validatedAmount = Math.min(remainingAmount, parsed.amount);
    const paymentType =
      validatedAmount >= remainingAmount ? "settlement" : "dp";

    await validatePaymentProcess({
      orderId: input.order.id,
      paymentMethodId: qrisMethod.id,
      paymentType,
      amount: validatedAmount,
      referenceNumber: effectiveReferenceId,
      proofImageHash: input.forensics?.dHash ?? null,
      fraudRiskScore: fraudResult.score,
      notes: `Auto-validasi OCR lokal (Ref: ${effectiveReferenceId}, Waktu: ${parsed.timestampRaw ?? "-"}, Confidence: ${Math.round(input.ocrConfidence)}%, Risk: ${fraudResult.score}/100)`,
      actorName: "OCR Auto-Validasi",
    });

    autoValidated = true;
    const inv = await getOrderInvoiceData(input.order.id, input.requestOrigin);
    updatedInvoiceUrl = inv.publicUrl;
  }

  const firstName = extractFirstName(input.order.customer.fullNameKtp);
  const sapaan = firstName ? `kak ${firstName}` : "kak";
  const detectedMerchantLabel =
    evaluation.matchedMerchant ?? (parsed.detectedNames.join(", ") || "-");

  const groupLines: string[] = [];
  if (heldByFraudRisk) {
    groupLines.push(
      `🚨 *Suspect Edit — Tahan Validasi* — \`${input.order.bookingCode}\``,
      `${input.order.customer.fullNameKtp} (${input.order.customer.phone})`,
      `Terbaca *${parsed.amount !== null ? formatRupiah(parsed.amount) : "-"}* / Sisa *${formatRupiah(remainingAmount)}* · Risk ${fraudResult.score}/100`,
      `Ref: \`${parsed.referenceId ?? "-"}\` · ${parsed.timestampRaw ?? "-"} · ${detectedMerchantLabel}`,
      ...fraudResult.flags.map((flag) => `- ${flag.reason} (+${flag.weight})`),
      `_Cek mutasi rekening dulu, balas /validate jika dana benar masuk_`
    );
  } else if (heldByMaxAmount) {
    groupLines.push(
      `🛡️ *Perlu Cek Manual (> ${formatRupiah(maxAutoAmount)})* — \`${input.order.bookingCode}\``,
      `${input.order.customer.fullNameKtp} (${input.order.customer.phone})`,
      `Terbaca *${parsed.amount !== null ? formatRupiah(parsed.amount) : "-"}* / Sisa *${formatRupiah(remainingAmount)}* · Risk ${fraudResult.score}/100`,
      `Ref: \`${parsed.referenceId ?? "-"}\` · ${parsed.timestampRaw ?? "-"} · ${detectedMerchantLabel}`,
      `_Cek mutasi lalu balas /validate di chat pelanggan_`
    );
  } else {
    const headerIcon = autoValidated ? "✅" : evaluation.isValid ? "🧾" : "⚠️";
    groupLines.push(
      `${headerIcon} *Bukti Transfer (${verdictLabelId(evaluation.verdict)})* — \`${input.order.bookingCode}\``,
      `${input.order.customer.fullNameKtp} (${input.order.customer.phone})`,
      `Terbaca *${parsed.amount !== null ? formatRupiah(parsed.amount) : "-"}* / Sisa *${formatRupiah(remainingAmount)}* · Risk ${fraudResult.score}/100`,
      `Ref: \`${effectiveReferenceId ?? "-"}\` · ${parsed.timestampRaw ?? "-"} · ${detectedMerchantLabel}`,
      autoValidated
        ? `_Otomatis tervalidasi oleh OCR_`
        : evaluation.isValid
          ? `_Cocok — balas /validate di chat pelanggan_`
          : `_${evaluation.reasons.join(" ")}_`
    );
  }

  void sendGroupNotification(groupLines.join("\n"));

  let fallbackReplyText = "";
  const refNote = parsed.referenceId ? ` (ID *${parsed.referenceId}*)` : "";
  if (autoValidated) {
    const nextRemaining = Math.max(0, remainingAmount - validatedAmount);
    const statusLabel =
      nextRemaining === 0
        ? "*Sudah Dibayar* (Lunas)"
        : `*DP Tercatat* (sisa *${formatRupiah(nextRemaining)}*)`;
    fallbackReplyText = `Sip ${sapaan}, pembayaran *${input.order.bookingCode}* sebesar *${formatRupiah(validatedAmount)}*${refNote} sudah masuk dan terverifikasi. Status sekarang ${statusLabel}.${updatedInvoiceUrl ? `\nInvoice: ${updatedInvoiceUrl}` : ""}`;
  } else if (evaluation.isValid && (heldByFraudRisk || heldByMaxAmount)) {
    fallbackReplyText = `Sip ${sapaan}, bukti transfer untuk *${input.order.bookingCode}* sudah masuk, sebentar dicek manual dulu sama admin ya.`;
  } else if (evaluation.isValid && !effectiveReferenceId && autoValidateEnabled) {
    fallbackReplyText = `Sip ${sapaan}, nominal *${formatRupiah(parsed.amount ?? 0)}* sudah kebaca tapi detail waktu/ID transaksinya belum lengkap. Boleh kirim ulang screenshot penuhnya ya biar langsung kecek.`;
  } else if (evaluation.isValid) {
    fallbackReplyText = `Sip ${sapaan}, bukti transfer *${formatRupiah(parsed.amount ?? 0)}*${refNote} untuk *${input.order.bookingCode}* sudah masuk dan cocok, sebentar dicek final sama admin ya.`;
  } else if (evaluation.verdict === "duplicate_reference") {
    fallbackReplyText = `Maaf ${sapaan}, ID transaksi *${parsed.referenceId}* sudah pernah tercatat di pesanan lain. Boleh cek ulang dan kirim bukti transfer terbaru untuk *${input.order.bookingCode}* ya.`;
  } else if (evaluation.verdict === "amount_mismatch") {
    fallbackReplyText =
      parsed.amount !== null
        ? `Maaf ${sapaan}, di bukti terbaca *${formatRupiah(parsed.amount)}*, sedangkan minimal DP *${formatRupiah(minDpAmount)}* (sisa *${formatRupiah(remainingAmount)}*). Boleh dicek ulang ya.`
        : `Maaf ${sapaan}, nominal di bukti transfernya belum kebaca jelas. Boleh kirim ulang foto yang lebih jelas ya.`;
  } else if (evaluation.verdict === "merchant_mismatch") {
    fallbackReplyText = `Maaf ${sapaan}, nama penerima/merchant di bukti transfer belum cocok dengan QRIS/rekening kami. Boleh dicek ulang ya.`;
  } else if (evaluation.verdict === "stale_timestamp") {
    fallbackReplyText = `Maaf ${sapaan}, waktu transaksi di bukti (${parsed.timestampRaw}) terbaca lebih lama dari pesanan *${input.order.bookingCode}*. Boleh kirim bukti transfer terbarunya ya.`;
  } else {
    fallbackReplyText = `Maaf ${sapaan}, bukti transfernya belum kebaca jelas. Boleh kirim ulang screenshot yang kelihatan nominal dan waktunya ya.`;
  }

  let finalInstruction = "";
  if (autoValidated) {
    finalInstruction = `- HASIL AKHIR: SUDAH TERVALIDASI OTOMATIS (${formatRupiah(validatedAmount)}). Status order sekarang Sudah Dibayar. Link invoice: ${updatedInvoiceUrl ?? "-"}. Balas 1 paragraf singkat tanpa emoji, konfirmasi pembayaran sudah masuk, sertakan link invoice, lalu jawab pertanyaan tambahan di caption jika ada. DILARANG bilang sedang dicek admin.`;
  } else if (evaluation.isValid && (heldByFraudRisk || heldByMaxAmount)) {
    finalInstruction = `- HASIL AKHIR: Bukti ditahan untuk cek manual admin. Balas 1 kalimat singkat, netral, tanpa emoji: konfirmasi bukti untuk ${input.order.bookingCode} sudah masuk dan sebentar dicek admin dulu, lalu jawab pertanyaan di caption jika ada. DILARANG menuduh editan/palsu, DILARANG sebut skor risiko/bagian keuangan.`;
  } else if (evaluation.isValid && !effectiveReferenceId && autoValidateEnabled) {
    finalInstruction = `- HASIL AKHIR: Nominal cocok tetapi waktu/ID transaksi tidak lengkap di screenshot. Balas 1 kalimat singkat tanpa emoji, minta kirim ulang SS penuh yang kelihatan waktu & detail transaksi.`;
  } else if (evaluation.isValid) {
    finalInstruction = `- HASIL AKHIR: Bukti cocok (Mode Semi-Otomatis). Sampaikan 1 kalimat singkat tanpa emoji bahwa bukti sudah masuk & dicek final admin.`;
  } else {
    finalInstruction = `- HASIL AKHIR: DITOLAK / PERLU BUKTI ULANG. Jelaskan 1 kalimat singkat tanpa emoji alasannya sesuai hasil OCR di atas, lalu jawab pertanyaan di caption jika ada. DILARANG menuduh editan/palsu dan DILARANG mengarang alasan sistem delay.`;
  }

  const aiPromptPayload = [
    `[SYSTEM_OCR_BUKTI_TRANSFER - FAKTA SISTEM]`,
    `Pelanggan mengirim foto bukti transfer${input.caption ? ` dengan pesan: "${input.caption}"` : ""}.`,
    `Order Aktif: ${input.order.bookingCode} | Sisa Tagihan ${formatRupiah(remainingAmount)} | Minimal DP ${formatRupiah(minDpAmount)}.`,
    `Hasil OCR Lokal (Confidence ${Math.round(input.ocrConfidence)}%):`,
    `- ID Transaksi: ${parsed.referenceId ?? "TIDAK TERBACA"}`,
    `- Timestamp Struk: ${parsed.timestampRaw ?? "TIDAK TERBACA"}`,
    `- Nominal Terbaca: ${parsed.amount !== null ? formatRupiah(parsed.amount) : "TIDAK TERBACA"}`,
    `- Nama/Merchant Terdeteksi: ${detectedMerchantLabel}`,
    `- Keputusan Sistem: ${verdictLabelId(evaluation.verdict)}`,
    `- Alasan: ${evaluation.reasons.join("; ")}`,
    finalInstruction,
  ].join("\n");

  return {
    evaluation,
    fraudResult,
    autoValidated,
    heldByFraudRisk,
    heldByMaxAmount,
    aiPromptPayload,
    fallbackReplyText,
  };
}
