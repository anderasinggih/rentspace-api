import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  orderAgreements,
  orderHistories,
  orders,
  waConversations,
  waMessages,
} from "@/db/schema";
import {
  buildAgreementDocumentNumber,
  buildAgreementPdfFileName,
  computeAgreementVerificationHash,
  parseAgreementClauses,
  parseSignaturePngDataUrl,
  type AgreementSummaryView,
} from "@/lib/agreement";
import { formatDateTimeId } from "@/lib/format";
import { verifyInvoiceShareToken } from "@/lib/invoice-token";
import { saveChatMediaBuffer } from "@/lib/media-storage";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import { assertPositiveInt } from "@/lib/validation";
import { phone08ToWaJid } from "@/lib/whatsapp-format";
import { recordActivity } from "./activity.service";
import { generateAgreementPdfBuffer } from "./agreement-pdf.service";
import { sendWaMediaMessage } from "./wa-gateway.service";

const AGREEMENTS_DIR = path.join(process.cwd(), "storage", "agreements");
const FIRST_PARTY_SIG_PATH = path.join(
  AGREEMENTS_DIR,
  "first-party-signature.png"
);

function ensureAgreementsDir(): void {
  fs.mkdirSync(AGREEMENTS_DIR, { recursive: true });
}

export function hasFirstPartySignature(): boolean {
  return fs.existsSync(FIRST_PARTY_SIG_PATH);
}

export function getFirstPartySignatureBuffer(): Buffer | null {
  if (!fs.existsSync(FIRST_PARTY_SIG_PATH)) {
    return null;
  }
  return fs.readFileSync(FIRST_PARTY_SIG_PATH);
}

export function saveFirstPartySignature(signatureDataUrl: unknown): void {
  const pngBuffer = parseSignaturePngDataUrl(signatureDataUrl);
  ensureAgreementsDir();
  fs.writeFileSync(FIRST_PARTY_SIG_PATH, pngBuffer);
}

export function deleteFirstPartySignature(): void {
  if (fs.existsSync(FIRST_PARTY_SIG_PATH)) {
    fs.unlinkSync(FIRST_PARTY_SIG_PATH);
  }
}

function toAgreementSummary(
  row: typeof orderAgreements.$inferSelect
): AgreementSummaryView {
  return {
    id: row.id,
    documentNumber: row.documentNumber,
    signerName: row.signerName,
    signedAt: row.signedAt.toISOString(),
    verificationHash: row.verificationHash,
    waSentAt: row.waSentAt ? row.waSentAt.toISOString() : null,
    waSendError: row.waSendError ?? null,
    pdfFileName: row.pdfFileName,
  };
}

export async function sendAgreementPdfToWhatsApp(orderId: number): Promise<{
  sent: boolean;
  error: string | null;
  waSentAt: string | null;
}> {
  const id = assertPositiveInt(orderId, "ID transaksi");
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, id),
    with: {
      customer: true,
      agreement: true,
      items: {
        with: {
          unit: { with: { unitModel: true } },
        },
      },
    },
  });

  if (!order || !order.agreement) {
    throw new Error("Surat perjanjian untuk transaksi ini belum ditandatangani.");
  }

  const safePdfName = path.basename(order.agreement.pdfFileName);
  const pdfPath = path.join(AGREEMENTS_DIR, safePdfName);
  if (!fs.existsSync(pdfPath)) {
    throw new Error("File PDF surat perjanjian tidak ditemukan di penyimpanan.");
  }

  const pdfBuffer = fs.readFileSync(pdfPath);
  const [bizSetting] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.settingKey, "business_name"))
    .limit(1);
  const businessName = bizSetting?.value.trim() || "RentalPlus";

  const [conv] = await db
    .select()
    .from(waConversations)
    .where(
      or(
        eq(waConversations.customerId, order.customerId),
        eq(waConversations.phone, order.customer.phone)
      )
    )
    .orderBy(desc(waConversations.lastMessageAt))
    .limit(1);

  const targetJid = conv?.waJid ?? phone08ToWaJid(order.customer.phone);
  const unitList = order.items
    .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
    .join(", ");
  const caption = [
    `Halo Kak ${order.customer.fullNameKtp},`,
    `Terima kasih telah menandatangani Surat Perjanjian Sewa *${order.agreement.documentNumber}* untuk transaksi *${order.bookingCode}*.`,
    `Unit: ${unitList}`,
    `Jadwal: ${formatDateTimeId(order.startAt)} s/d ${formatDateTimeId(order.endAt)}`,
    `Terlampir salinan resmi PDF surat perjanjian Anda dari ${businessName}.`,
  ].join("\n");

  const now = new Date();
  try {
    const sent = await sendWaMediaMessage({
      target: targetJid,
      mediaType: "document",
      buffer: pdfBuffer,
      mimeType: "application/pdf",
      fileName: buildAgreementPdfFileName(order.bookingCode),
      caption,
    });

    await db
      .update(orderAgreements)
      .set({ waSentAt: now, waSendError: null })
      .where(eq(orderAgreements.id, order.agreement.id));

    if (conv) {
      const storedChatPdf = await saveChatMediaBuffer({
        buffer: pdfBuffer,
        mimeType: "application/pdf",
        originalName: buildAgreementPdfFileName(order.bookingCode),
      });
      await Promise.all([
        db.insert(waMessages).values({
          conversationId: conv.id,
          externalId: sent.externalId,
          direction: "outbound",
          senderType: "system",
          messageType: "document",
          body: caption,
          mediaUrl: storedChatPdf.mediaUrl,
          mediaMimeType: storedChatPdf.mimeType,
          mediaFileName: storedChatPdf.displayFileName,
          deliveryStatus: "sent",
          errorMessage: null,
          createdAt: now,
        }),
        db
          .update(waConversations)
          .set({ lastMessageAt: now, updatedAt: now })
          .where(eq(waConversations.id, conv.id)),
      ]);
    }

    return { sent: true, error: null, waSentAt: now.toISOString() };
  } catch (error) {
    const errMessage =
      error instanceof Error
        ? error.message
        : "Gagal mengirim file PDF ke WhatsApp.";
    await db
      .update(orderAgreements)
      .set({ waSendError: errMessage.slice(0, 500) })
      .where(eq(orderAgreements.id, order.agreement.id));
    return { sent: false, error: errMessage, waSentAt: null };
  }
}

export async function signOrderAgreementPublic(input: {
  bookingCode: string;
  token: string;
  signatureDataUrl: unknown;
  acceptedTerms: unknown;
  signerIp?: string | null;
  signerUserAgent?: string | null;
}): Promise<{
  agreement: AgreementSummaryView;
  waSent: boolean;
  waError: string | null;
}> {
  const normalizedCode = input.bookingCode.trim().toUpperCase();
  if (!normalizedCode || !verifyInvoiceShareToken(normalizedCode, input.token)) {
    throw new Error("Tautan invoice tidak valid atau tidak memiliki izin akses.");
  }

  if (input.acceptedTerms !== true) {
    throw new Error(
      "Anda wajib mencentang persetujuan surat perjanjian sebelum menandatangani."
    );
  }

  const signaturePngBuffer = parseSignaturePngDataUrl(input.signatureDataUrl);

  const [order, settingRows] = await Promise.all([
    db.query.orders.findFirst({
      where: eq(orders.bookingCode, normalizedCode),
      with: {
        customer: true,
        branch: { with: { location: true } },
        status: true,
        agreement: true,
        items: {
          with: {
            unit: { with: { unitModel: true } },
          },
        },
      },
    }),
    db
      .select()
      .from(appSettings)
      .where(
        inArray(appSettings.settingKey, [
          "business_name",
          "business_address",
          "business_phone",
          "city_name",
          "agreement_clauses",
          "agreement_first_party_name",
          "agreement_first_party_role",
        ])
      ),
  ]);

  if (!order) {
    throw new Error("Transaksi tidak ditemukan.");
  }
  if (order.status.code === "cancel") {
    throw new Error(
      "Transaksi yang sudah dibatalkan tidak dapat ditandatangani."
    );
  }
  if (order.agreement) {
    throw new Error(
      "Surat perjanjian untuk transaksi ini sudah ditandatangani sebelumnya."
    );
  }

  const settingMap = new Map(settingRows.map((row) => [row.settingKey, row.value]));
  const requireSetting = (key: string, label: string): string => {
    const val = settingMap.get(key)?.trim();
    if (!val) {
      throw new Error(`Pengaturan "${label}" belum dikonfigurasi.`);
    }
    return val;
  };

  const businessName = requireSetting("business_name", "Nama Usaha");
  const businessAddress = requireSetting("business_address", "Alamat Utama");
  const businessPhone = requireSetting("business_phone", "Nomor WhatsApp Admin");
  const cityName = settingMap.get("city_name")?.trim() || "";
  const firstPartyName =
    settingMap.get("agreement_first_party_name")?.trim() || businessName;
  const firstPartyRole =
    settingMap.get("agreement_first_party_role")?.trim() || null;
  const firstPartySignaturePngBuffer = getFirstPartySignatureBuffer();
  const rawClauses = requireSetting(
    "agreement_clauses",
    "Poin Surat Perjanjian Sewa (PDF)"
  );
  const clauses = parseAgreementClauses(rawClauses);
  if (clauses.length === 0) {
    throw new Error("Poin Surat Perjanjian Sewa belum memiliki isi yang valid.");
  }

  const now = new Date();
  const documentNumber = buildAgreementDocumentNumber(order.bookingCode);
  const signerName = order.customer.fullNameKtp;
  const verificationHash = computeAgreementVerificationHash({
    documentNumber,
    bookingCode: order.bookingCode,
    signerName,
    customerPhone: order.customer.phone,
    signedAtIso: now.toISOString(),
    clausesText: clauses.join("\n"),
    signatureBuffer: signaturePngBuffer,
  });

  const pdfBuffer = await generateAgreementPdfBuffer({
    documentNumber,
    bookingCode: order.bookingCode,
    signedAt: now,
    verificationHash,
    business: {
      name: businessName,
      address: businessAddress,
      phone: businessPhone,
      city: cityName,
    },
    firstParty: {
      name: firstPartyName,
      role: firstPartyRole,
      signaturePngBuffer: firstPartySignaturePngBuffer,
    },
    branch: {
      name: order.branch.name,
      phone: order.branch.phone,
      address: order.branch.location?.address ?? null,
      city: order.branch.location?.city ?? null,
    },
    customer: {
      fullNameKtp: order.customer.fullNameKtp,
      phone: order.customer.phone,
      email: order.customer.email,
      address: order.customer.address,
    },
    rental: {
      startAt: order.startAt,
      endAt: order.endAt,
      totalAmount: order.totalAmount,
      items: order.items.map((item) => ({
        unitCode: item.unit.unitCode,
        modelName: item.unit.unitModel.name,
        storageSpec: item.unit.unitModel.storageSpec,
        color: item.unit.color,
        imei: item.unit.imei ?? null,
        serialNumber: item.unit.serialNumber ?? null,
        quantityHours: item.quantityHours,
        subtotal: item.subtotal,
      })),
    },
    clauses,
    signerName,
    signaturePngBuffer,
  });

  ensureAgreementsDir();
  const suffix = crypto.randomBytes(4).toString("hex");
  const safeCode = order.bookingCode.replace(/[^A-Za-z0-9-]/g, "");
  const signatureFileName = `sig-${safeCode}-${suffix}.png`;
  const pdfFileName = `agreement-${safeCode}-${suffix}.pdf`;

  fs.writeFileSync(path.join(AGREEMENTS_DIR, signatureFileName), signaturePngBuffer);
  fs.writeFileSync(path.join(AGREEMENTS_DIR, pdfFileName), pdfBuffer);

  const [inserted] = await db
    .insert(orderAgreements)
    .values({
      orderId: order.id,
      documentNumber,
      signerName,
      signatureFileName,
      pdfFileName,
      clausesSnapshot: clauses.join("\n"),
      verificationHash,
      signerIp: input.signerIp ? input.signerIp.slice(0, 64) : null,
      signerUserAgent: input.signerUserAgent
        ? input.signerUserAgent.slice(0, 255)
        : null,
      signedAt: now,
      waSentAt: null,
      waSendError: null,
      createdAt: now,
    })
    .$returningId();

  await Promise.all([
    db.insert(orderHistories).values({
      orderId: order.id,
      actorType: "system",
      actorName: signerName,
      action: "agreement_signed",
      diffJson: JSON.stringify({
        documentNumber,
        verificationHash: verificationHash.slice(0, 16),
      }),
      createdAt: now,
    }),
    recordActivity({
      actorType: "system",
      actorName: signerName,
      module: "orders",
      action: "order.agreement_signed",
      entityType: "order",
      entityId: order.bookingCode,
      entityLabel: order.bookingCode,
      entityHref: getOrderInvoiceHref(order.bookingCode),
      summary: `Penyewa ${signerName} menandatangani surat perjanjian ${documentNumber}`,
    }),
  ]);

  const waResult = await sendAgreementPdfToWhatsApp(order.id);
  const [saved] = await db
    .select()
    .from(orderAgreements)
    .where(eq(orderAgreements.id, inserted.id))
    .limit(1);

  if (!saved) {
    throw new Error("Gagal memuat data surat perjanjian tersimpan.");
  }

  return {
    agreement: toAgreementSummary(saved),
    waSent: waResult.sent,
    waError: waResult.error,
  };
}

export async function readOrderAgreementPdf(orderId: number): Promise<{
  buffer: Buffer;
  downloadFileName: string;
}> {
  const id = assertPositiveInt(orderId, "ID transaksi");
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, id),
    with: { agreement: true },
  });

  if (!order || !order.agreement) {
    throw new Error("Surat perjanjian untuk transaksi ini belum tersedia.");
  }

  const safePdfName = path.basename(order.agreement.pdfFileName);
  const fullPath = path.join(AGREEMENTS_DIR, safePdfName);
  if (!fs.existsSync(fullPath)) {
    throw new Error("File PDF surat perjanjian tidak ditemukan.");
  }

  return {
    buffer: fs.readFileSync(fullPath),
    downloadFileName: buildAgreementPdfFileName(order.bookingCode),
  };
}

export async function readPublicOrderAgreementPdf(
  bookingCode: string,
  token: string
): Promise<{
  buffer: Buffer;
  downloadFileName: string;
}> {
  const normalizedCode = bookingCode.trim().toUpperCase();
  if (!normalizedCode || !verifyInvoiceShareToken(normalizedCode, token)) {
    throw new Error("Tautan surat perjanjian tidak valid.");
  }

  const [matched] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.bookingCode, normalizedCode))
    .limit(1);

  if (!matched) {
    throw new Error("Transaksi tidak ditemukan.");
  }

  return readOrderAgreementPdf(matched.id);
}
