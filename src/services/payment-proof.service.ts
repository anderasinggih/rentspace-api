import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, paymentMethods, payments } from "@/db/schema";
import { formatRupiah } from "@/lib/format";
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
  autoValidated: boolean;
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
  caption: string;
  requestOrigin?: string | null;
}): Promise<PaymentProofProcessResult> {
  const parsed = parsePaymentProofOcr(input.ocrText);

  const [settingRows, activeMethods, staticQris] = await Promise.all([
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
          "business_name",
        ])
      ),
    db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .orderBy(asc(paymentMethods.sortOrder)),
    getStaticQrisInfo().catch(() => null),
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

  let autoValidated = false;
  let updatedInvoiceUrl: string | null = null;
  let validatedAmount = 0;

  if (
    autoValidateEnabled &&
    evaluation.isValid &&
    parsed.amount !== null &&
    parsed.referenceId !== null &&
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
      referenceNumber: parsed.referenceId,
      notes: `Auto-validasi OCR lokal (Ref: ${parsed.referenceId}, Waktu: ${parsed.timestampRaw ?? "-"}, Confidence: ${Math.round(input.ocrConfidence)}%)`,
      actorName: "OCR Auto-Validasi",
    });

    autoValidated = true;
    const inv = await getOrderInvoiceData(input.order.id, input.requestOrigin);
    updatedInvoiceUrl = inv.publicUrl;
  }

  const firstName = extractFirstName(input.order.customer.fullNameKtp);
  const sapaan = firstName ? `kak ${firstName}` : "kak";

  const groupLines = [
    `*HASIL OCR BUKTI TRANSFER — ${verdictLabelId(evaluation.verdict)}*`,
    `Order: *${input.order.bookingCode}*`,
    `Penyewa: ${input.order.customer.fullNameKtp} (${input.order.customer.phone})`,
    `Tagihan Sisa: *${formatRupiah(remainingAmount)}* (Min DP: ${formatRupiah(minDpAmount)})`,
    `ID Transaksi: *${parsed.referenceId ?? "Tidak terbaca"}*`,
    `Waktu Struk: ${parsed.timestampRaw ?? "Tidak terbaca"}`,
    `Nominal OCR: *${parsed.amount !== null ? formatRupiah(parsed.amount) : "Tidak terbaca"}*`,
    `Merchant/Nama: ${evaluation.matchedMerchant ?? (parsed.detectedNames.join(", ") || "Tidak terbaca")}`,
    `Catatan OCR: ${evaluation.reasons.join(" ")}`,
    autoValidated
      ? "Status: *Otomatis divalidasi (Auto-Validasi OCR aktif).*"
      : evaluation.isValid
        ? "Aksi: Cek mutasi lalu balas */validate* di chat pelanggan."
        : "Aksi: AI sudah meminta konfirmasi / bukti ulang ke pelanggan.",
  ];

  void sendGroupNotification(groupLines.join("\n"));

  let fallbackReplyText = "";
  if (autoValidated) {
    fallbackReplyText = `Mantap ${sapaan}, pembayaran *${input.order.bookingCode}* sebesar *${formatRupiah(validatedAmount)}* sudah terverifikasi otomatis ya.${updatedInvoiceUrl ? `\n\nInvoice terbaru:\n${updatedInvoiceUrl}` : ""}`;
  } else if (evaluation.isValid) {
    fallbackReplyText = `Sip ${sapaan}, bukti transfer sebesar *${formatRupiah(parsed.amount ?? 0)}* (ID: *${parsed.referenceId ?? "-"}*) untuk *${input.order.bookingCode}* udah kebaca dan cocok. Sebentar dicek final dulu sama admin ya.`;
  } else if (evaluation.verdict === "duplicate_reference") {
    fallbackReplyText = `Maaf ${sapaan}, ID transaksi *${parsed.referenceId}* sudah pernah tercatat di sistem sebelumnya. Boleh cek ulang dan kirim bukti transfer terbaru untuk *${input.order.bookingCode}* ya.`;
  } else if (evaluation.verdict === "amount_mismatch") {
    fallbackReplyText =
      parsed.amount !== null
        ? `Maaf ${sapaan}, di bukti terbaca nominal *${formatRupiah(parsed.amount)}*, sedangkan minimal DP *${formatRupiah(minDpAmount)}* (total sisa *${formatRupiah(remainingAmount)}*). Boleh dicek ulang ya.`
        : `Maaf ${sapaan}, nominal di screenshot bukti transfernya belum kebaca jelas. Boleh kirim ulang foto yang lebih jelas ya.`;
  } else if (evaluation.verdict === "merchant_mismatch") {
    fallbackReplyText = `Maaf ${sapaan}, nama tujuan/merchant di bukti transfernya belum cocok dengan QRIS/rekening resmi kami. Boleh dicek ulang buktinya ya.`;
  } else if (evaluation.verdict === "stale_timestamp") {
    fallbackReplyText = `Maaf ${sapaan}, tanggal pada bukti transfer (${parsed.timestampRaw}) terlihat lebih lama dari waktu pesanan *${input.order.bookingCode}*. Boleh pastikan lagi bukti transfer terbarunya ya.`;
  } else {
    fallbackReplyText = `Maaf ${sapaan}, bukti transfernya agak buram / belum terbaca jelas di sistem. Boleh kirim ulang screenshot yang lebih jelas (kelihatan nominal, tanggal, dan ID transaksinya) ya.`;
  }

  const aiPromptPayload = [
    `[SYSTEM_OCR_BUKTI_TRANSFER - BUKAN PESAN LANGSUNG USER, JADIKAN ACUAN FAKTA]`,
    `Pelanggan baru mengirim foto bukti transfer${input.caption ? ` dengan caption: "${input.caption}"` : ""}.`,
    `Data Order Aktif: Kode ${input.order.bookingCode} | Sisa Tagihan ${formatRupiah(remainingAmount)} | Minimal DP ${formatRupiah(minDpAmount)}.`,
    `Hasil Ekstraksi OCR Lokal (Confidence ${Math.round(input.ocrConfidence)}%):`,
    `- ID Transaksi: ${parsed.referenceId ?? "TIDAK TERBACA"}`,
    `- Timestamp Struk: ${parsed.timestampRaw ?? "TIDAK TERBACA"}`,
    `- Nominal Terbaca: ${parsed.amount !== null ? formatRupiah(parsed.amount) : "TIDAK TERBACA"}`,
    `- Nama/Merchant Terdeteksi: ${evaluation.matchedMerchant ?? (parsed.detectedNames.join(", ") || "TIDAK TERBACA")}`,
    `- Keputusan Sistem: ${verdictLabelId(evaluation.verdict)}`,
    `- Alasan: ${evaluation.reasons.join("; ")}`,
    autoValidated
      ? `- Status Pembayaran Sekarang: SUDAH OTOMATIS TERVALIDASI (${formatRupiah(validatedAmount)}). Link invoice: ${updatedInvoiceUrl ?? "-"}. Konfirmasikan dengan ramah & singkat.`
      : evaluation.isValid
        ? `- Status Pembayaran Sekarang: BELUM DIVALIDASI FINAL ADMIN (Mode Semi-Otomatis). Sampaikan singkat & ramah bahwa bukti terbaca cocok (sebutkan nominal & ID transaksi singkat) dan sedang dicek final admin. DILARANG bilang sudah lunas.`
        : `- Status Pembayaran Sekarang: DITOLAK / PERLU BUKTI ULANG. Jelaskan sopan & singkat alasannya sesuai hasil OCR di atas, minta kirim bukti yang benar/jelas.`,
  ].join("\n");

  return {
    evaluation,
    autoValidated,
    aiPromptPayload,
    fallbackReplyText,
  };
}
