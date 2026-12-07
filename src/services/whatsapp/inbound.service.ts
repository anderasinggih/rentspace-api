import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers, waConversations, waMessages } from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import {
  saveChatMediaBuffer,
  saveDataUrlAsChatMedia,
} from "@/lib/media-storage";
import type { PaymentProofForensicsInput } from "@/lib/payment-fraud-scorer";
import { isWaGroupJid } from "@/lib/route-slugs";
import { isHumanTakeoverExpired } from "@/lib/takeover";
import { assertNonEmpty } from "@/lib/validation";
import {
  detectQrisPaymentRequest,
  extractFirstName,
  formatTextForWhatsApp,
  isAdminHandoffRequest,
  isInvoiceLinkRequest,
  isPaymentClaimMessage,
  normalizePhoneTo08,
  parseAdminValidateCommand,
  resolveActiveSenderPhone08,
  splitForWhatsAppBubbles,
} from "@/lib/whatsapp-format";
import { scheduleConversationMemoryRefresh } from "../conversation-memory.service";
import { generateRentalAiReply, getGeminiConfig } from "../gemini.service";
import { getOrderInvoiceData } from "../invoice.service";
import { processIncomingPaymentProofOcr } from "../payment-proof.service";
import { notifyOrderLifecycleEvent } from "../wa-notification.service";
import { syncConversationAvatar } from "./conversations.service";
import {
  executeAdminValidateCommand,
  findLatestOrderForConversation,
  findLatestUnpaidOrderForConversation,
  getTakeoverDeadlineFromSettings,
  recordOutboundBubbles,
} from "./shared";
import type { InboundWebhookBatchItem, InboundWebhookMedia } from "./types";

function formatHistoryMessageText(msg: {
  direction: "inbound" | "outbound";
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  mediaFileName: string | null;
}): string {
  const cleanBody = msg.body.trim();
  if (msg.messageType === "text") {
    return cleanBody;
  }
  const actor = msg.direction === "inbound" ? "Pelanggan" : "Admin/AI";
  const mediaLabel =
    msg.messageType === "image"
      ? "foto"
      : msg.messageType === "video"
        ? "video"
        : msg.messageType === "audio"
          ? "voice note"
          : msg.mediaFileName
            ? `dokumen (${msg.mediaFileName})`
            : "dokumen";
  if (cleanBody) {
    return `[${actor} mengirim ${mediaLabel}] ${cleanBody}`;
  }
  return `[${actor} mengirim ${mediaLabel}]`;
}

export async function handleInboundWaWebhook(input: {
  waJid: string;
  senderPn?: string | null;
  body: string;
  pushName?: string | null;
  externalId?: string | null;
  quotedExternalId?: string | null;
  fromMe?: boolean;
  media?: InboundWebhookMedia | null;
  ocrText?: string | null;
  ocrConfidence?: number | null;
  forensics?: PaymentProofForensicsInput | null;
  batch?: InboundWebhookBatchItem[];
  requestOrigin?: string | null;
}): Promise<{
  conversationId: number;
  shouldReply: boolean;
  quoteIncoming?: boolean;
  replyText: string | null;
  replyBubbles: string[];
  attachments: Array<{ imageDataUrl: string; caption: string }>;
  mode: "ai_auto" | "human_takeover";
}> {
  const waJid = assertNonEmpty(input.waJid, "WhatsApp JID");
  const batchItems: InboundWebhookBatchItem[] =
    !input.fromMe && Array.isArray(input.batch) && input.batch.length > 0
      ? input.batch
      : [
          {
            body: (input.body ?? "").trim(),
            externalId: input.externalId ?? null,
            quotedExternalId: input.quotedExternalId ?? null,
            media: input.media ?? null,
            ocrText: input.ocrText ?? null,
            ocrConfidence: input.ocrConfidence ?? null,
            forensics: input.forensics ?? null,
          },
        ];

  const hasAnyContent = batchItems.some(
    (item) => item.body.trim().length > 0 || Boolean(item.media?.base64)
  );
  if (!hasAnyContent) {
    throw new Error("Isi pesan masuk wajib diisi.");
  }

  let savedMedia: {
    mediaUrl: string;
    mimeType: string;
    displayFileName: string;
    messageType: "image" | "video" | "audio" | "document";
  } | null = null;

  if (input.fromMe && input.media?.base64) {
    const buffer = Buffer.from(input.media.base64, "base64");
    const stored = await saveChatMediaBuffer({
      buffer,
      mimeType: input.media.mimeType,
      originalName: input.media.fileName,
    });
    savedMedia = {
      mediaUrl: stored.mediaUrl,
      mimeType: stored.mimeType,
      displayFileName: stored.displayFileName,
      messageType: input.media.type,
    };
  }

  const body = (input.body ?? "").trim();
  const detectedPhone08 = resolveActiveSenderPhone08(waJid, input.senderPn);
  const phone08 =
    detectedPhone08 ?? waJid.split("@")[0]?.slice(0, 24) ?? "unknown";
  const now = new Date();

  let [conv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.waJid, waJid))
    .limit(1);

  if (!conv) {
    const [matchedCustomer] = detectedPhone08
      ? await db
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.phone, detectedPhone08))
          .limit(1)
      : [undefined];

    const isGroup = isWaGroupJid(waJid);
    const initialTakeoverUntil =
      !isGroup && input.fromMe
        ? await getTakeoverDeadlineFromSettings(now)
        : null;

    const [created] = await db
      .insert(waConversations)
      .values({
        customerId: isGroup ? null : matchedCustomer?.id ?? null,
        waJid,
        phone: phone08,
        displayName: input.pushName?.trim() || null,
        mode: isGroup || input.fromMe ? "human_takeover" : "ai_auto",
        humanTakeoverUntil: initialTakeoverUntil,
        lastMessageAt: now,
        unreadCount: input.fromMe ? 0 : 1,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    const [loaded] = await db
      .select()
      .from(waConversations)
      .where(eq(waConversations.id, created.id))
      .limit(1);
    if (!loaded) {
      throw new Error("Gagal membuat percakapan WhatsApp.");
    }
    conv = loaded;
  } else if (detectedPhone08 && conv.phone !== detectedPhone08) {
    let nextCustomerId = conv.customerId;
    if (!nextCustomerId) {
      const [matchedCustomer] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.phone, detectedPhone08))
        .limit(1);
      nextCustomerId = matchedCustomer?.id ?? null;
    }
    await db
      .update(waConversations)
      .set({
        phone: detectedPhone08,
        customerId: nextCustomerId,
        updatedAt: now,
      })
      .where(eq(waConversations.id, conv.id));
    conv = {
      ...conv,
      phone: detectedPhone08,
      customerId: nextCustomerId,
    };
  }

  let verifiedSenderPhone08 =
    detectedPhone08 ?? resolveActiveSenderPhone08(conv.waJid, conv.phone);
  if (!verifiedSenderPhone08 && conv.customerId) {
    const [linkedCustomer] = await db
      .select({ phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, conv.customerId))
      .limit(1);
    if (linkedCustomer?.phone) {
      verifiedSenderPhone08 = normalizePhoneTo08(linkedCustomer.phone);
    }
  }

  let resolvedReplyToId: number | null = null;
  if (input.quotedExternalId) {
    const [quotedRow] = await db
      .select({ id: waMessages.id })
      .from(waMessages)
      .where(
        and(
          eq(waMessages.conversationId, conv.id),
          eq(waMessages.externalId, input.quotedExternalId)
        )
      )
      .limit(1);
    resolvedReplyToId = quotedRow?.id ?? null;
  }

  if (input.fromMe) {
    if (input.externalId) {
      const [existingOut] = await db
        .select({ id: waMessages.id })
        .from(waMessages)
        .where(
          and(
            eq(waMessages.conversationId, conv.id),
            eq(waMessages.externalId, input.externalId)
          )
        )
        .limit(1);
      if (existingOut) {
        return {
          conversationId: conv.id,
          shouldReply: false,
          replyText: null,
          replyBubbles: [],
          attachments: [],
          mode: conv.mode,
        };
      }
    }

    const validateCmd = parseAdminValidateCommand(body);
    if (validateCmd.isValidateCommand) {
      const validated = await executeAdminValidateCommand({
        conv,
        command: validateCmd,
        actorName: "Admin WhatsApp",
        requestOrigin: input.requestOrigin,
      });

      const validatedNow = new Date();
      await Promise.all([
        db.insert(waMessages).values({
          conversationId: conv.id,
          externalId: input.externalId ?? null,
          direction: "outbound",
          senderType: "admin",
          messageType: "text",
          body: validated.confirmationText,
          mediaUrl: null,
          deliveryStatus: "sent",
          errorMessage: null,
          createdAt: validatedNow,
        }),
        db
          .update(waConversations)
          .set({
            lastMessageAt: validatedNow,
            unreadCount: 0,
            updatedAt: validatedNow,
          })
          .where(eq(waConversations.id, conv.id)),
      ]);

      return {
        conversationId: conv.id,
        shouldReply: true,
        replyText: validated.confirmationText,
        replyBubbles: [validated.confirmationText],
        attachments: [],
        mode: conv.mode,
      };
    }

    const takeoverUntil = await getTakeoverDeadlineFromSettings(now);
    await Promise.all([
      db.insert(waMessages).values({
        conversationId: conv.id,
        externalId: input.externalId ?? null,
        replyToMessageId: resolvedReplyToId,
        direction: "outbound",
        senderType: "admin",
        messageType: savedMedia?.messageType ?? "text",
        body,
        mediaUrl: savedMedia?.mediaUrl ?? null,
        mediaMimeType: savedMedia?.mimeType ?? null,
        mediaFileName: savedMedia?.displayFileName ?? null,
        deliveryStatus: "sent",
        errorMessage: null,
        createdAt: now,
      }),
      db
        .update(waConversations)
        .set({
          mode: "human_takeover",
          humanTakeoverUntil: takeoverUntil,
          lastMessageAt: now,
          updatedAt: now,
        })
        .where(eq(waConversations.id, conv.id)),
    ]);

    if (!isWaGroupJid(waJid)) {
      scheduleConversationMemoryRefresh(conv.id);
    }

    return {
      conversationId: conv.id,
      shouldReply: false,
      replyText: null,
      replyBubbles: [],
      attachments: [],
      mode: "human_takeover",
    };
  }

  let inboundMessageId: number | null = null;
  let imageMessageId: number | null = null;
  let insertedInboundCount = 0;
  let primaryOcrText = input.ocrText ?? "";
  let primaryOcrConfidence = input.ocrConfidence ?? 0;
  let primaryForensics: PaymentProofForensicsInput | null =
    input.forensics ?? null;
  const collectedBodies: string[] = [];

  for (let idx = 0; idx < batchItems.length; idx += 1) {
    const item = batchItems[idx];
    if (item.externalId) {
      const [existingInbound] = await db
        .select({ id: waMessages.id })
        .from(waMessages)
        .where(
          and(
            eq(waMessages.conversationId, conv.id),
            eq(waMessages.externalId, item.externalId)
          )
        )
        .limit(1);
      if (existingInbound) {
        continue;
      }
    }
    const itemBody = item.body.trim();
    let itemSavedMedia: {
      mediaUrl: string;
      mimeType: string;
      displayFileName: string;
      messageType: "image" | "video" | "audio" | "document";
    } | null = null;

    if (item.media?.base64) {
      const buffer = Buffer.from(item.media.base64, "base64");
      const stored = await saveChatMediaBuffer({
        buffer,
        mimeType: item.media.mimeType,
        originalName: item.media.fileName,
      });
      itemSavedMedia = {
        mediaUrl: stored.mediaUrl,
        mimeType: stored.mimeType,
        displayFileName: stored.displayFileName,
        messageType: item.media.type,
      };
      if (item.media.type === "image" || !savedMedia) {
        savedMedia = itemSavedMedia;
      }
    }

    if (!itemBody && !itemSavedMedia) {
      continue;
    }

    if (itemBody) {
      collectedBodies.push(itemBody);
    }

    let itemReplyToId: number | null = null;
    if (item.quotedExternalId) {
      const [quotedRow] = await db
        .select({ id: waMessages.id })
        .from(waMessages)
        .where(
          and(
            eq(waMessages.conversationId, conv.id),
            eq(waMessages.externalId, item.quotedExternalId)
          )
        )
        .limit(1);
      itemReplyToId = quotedRow?.id ?? null;
    }

    const [insertedRow] = await db
      .insert(waMessages)
      .values({
        conversationId: conv.id,
        externalId: item.externalId ?? null,
        replyToMessageId: itemReplyToId,
        direction: "inbound",
        senderType: "customer",
        messageType: itemSavedMedia?.messageType ?? "text",
        body: itemBody,
        mediaUrl: itemSavedMedia?.mediaUrl ?? null,
        mediaMimeType: itemSavedMedia?.mimeType ?? null,
        mediaFileName: itemSavedMedia?.displayFileName ?? null,
        deliveryStatus: "delivered",
        errorMessage: null,
        createdAt: new Date(now.getTime() + idx),
      })
      .$returningId();

    inboundMessageId = insertedRow?.id ?? inboundMessageId;
    insertedInboundCount += 1;
    if (itemSavedMedia?.messageType === "image") {
      imageMessageId = insertedRow?.id ?? imageMessageId;
      primaryOcrText = item.ocrText ?? primaryOcrText;
      primaryOcrConfidence = item.ocrConfidence ?? primaryOcrConfidence;
      primaryForensics = item.forensics ?? primaryForensics;
    }
  }

  if (insertedInboundCount === 0) {
    return {
      conversationId: conv.id,
      shouldReply: false,
      replyText: null,
      replyBubbles: [],
      attachments: [],
      mode: conv.mode,
    };
  }

  const effectiveBody =
    collectedBodies.length > 0 ? collectedBodies.join("\n") : body;
  const primaryQuoteMessageId = imageMessageId ?? inboundMessageId;

  await db
    .update(waConversations)
    .set({
      displayName: input.pushName?.trim() || conv.displayName,
      lastMessageAt: new Date(
        now.getTime() + Math.max(0, insertedInboundCount - 1)
      ),
      unreadCount: sql`${waConversations.unreadCount} + ${insertedInboundCount}`,
      updatedAt: new Date(),
    })
    .where(eq(waConversations.id, conv.id));

  if (!conv.avatarUrl) {
    void syncConversationAvatar(conv.id, false).catch(() => {});
  }

  if (isWaGroupJid(waJid)) {
    return {
      conversationId: conv.id,
      shouldReply: false,
      replyText: null,
      replyBubbles: [],
      attachments: [],
      mode: "human_takeover",
    };
  }

  if (isAdminHandoffRequest(effectiveBody)) {
    const handoffNow = new Date();
    const handoffTakeoverUntil =
      await getTakeoverDeadlineFromSettings(handoffNow);
    const handoffText =
      "Baik Kak, percakapan ini langsung kami alihkan ke Admin ya. Mohon tunggu sebentar, Admin segera membalas.";
    await Promise.all([
      db
        .update(waConversations)
        .set({
          mode: "human_takeover",
          humanTakeoverUntil: handoffTakeoverUntil,
          updatedAt: handoffNow,
        })
        .where(eq(waConversations.id, conv.id)),
      db.insert(waMessages).values({
        conversationId: conv.id,
        externalId: null,
        replyToMessageId: primaryQuoteMessageId,
        direction: "outbound",
        senderType: "system",
        messageType: "text",
        body: handoffText,
        mediaUrl: null,
        deliveryStatus: "sent",
        errorMessage: null,
        createdAt: handoffNow,
      }),
    ]);

    return {
      conversationId: conv.id,
      shouldReply: true,
      quoteIncoming: true,
      replyText: handoffText,
      replyBubbles: [handoffText],
      attachments: [],
      mode: "human_takeover",
    };
  }

  const takeoverExpired = isHumanTakeoverExpired(
    conv.mode,
    conv.humanTakeoverUntil,
    now
  );

  const effectiveMode: "ai_auto" | "human_takeover" = takeoverExpired
    ? "ai_auto"
    : conv.mode;

  if (takeoverExpired) {
    await db
      .update(waConversations)
      .set({
        mode: "ai_auto",
        humanTakeoverUntil: null,
        updatedAt: now,
      })
      .where(eq(waConversations.id, conv.id));
  }

  if (effectiveMode !== "ai_auto") {
    if (!isWaGroupJid(waJid)) {
      scheduleConversationMemoryRefresh(conv.id);
    }

    return {
      conversationId: conv.id,
      shouldReply: false,
      replyText: null,
      replyBubbles: [],
      attachments: [],
      mode: "human_takeover",
    };
  }

  if (savedMedia?.messageType === "image") {
    const unpaidOrder = await findLatestUnpaidOrderForConversation(conv);
    if (unpaidOrder) {
      const ocrResult = await processIncomingPaymentProofOcr({
        order: unpaidOrder,
        ocrText: primaryOcrText,
        ocrConfidence: primaryOcrConfidence,
        forensics: primaryForensics,
        caption: effectiveBody,
        requestOrigin: input.requestOrigin,
      });

      const hasExtraCaptionQuestion =
        effectiveBody.trim().length > 0 &&
        !isPaymentClaimMessage(effectiveBody);

      let finalReply = ocrResult.fallbackReplyText;

      if (hasExtraCaptionQuestion) {
        const aiConfig = await getGeminiConfig();
        if (aiConfig.autoReplyEnabled && aiConfig.modelName) {
          try {
            const recentImageHistoryRows = await db
              .select({
                direction: waMessages.direction,
                messageType: waMessages.messageType,
                body: waMessages.body,
                mediaFileName: waMessages.mediaFileName,
              })
              .from(waMessages)
              .where(eq(waMessages.conversationId, conv.id))
              .orderBy(desc(waMessages.createdAt), desc(waMessages.id))
              .limit(8 + batchItems.length);

            const imageHistory = recentImageHistoryRows
              .slice(batchItems.length)
              .reverse()
              .map((msg) => ({
                role:
                  msg.direction === "inbound"
                    ? ("user" as const)
                    : ("model" as const),
                text: formatHistoryMessageText(msg),
              }))
              .filter((item) => item.text.length > 0);

            const aiReply = await generateRentalAiReply({
              prompt: ocrResult.aiPromptPayload,
              history: imageHistory,
              conversationId: conv.id,
              senderPhone: verifiedSenderPhone08,
              requestOrigin: input.requestOrigin,
              includeLiveContext: false,
              enableTools: true,
              allowedTools: ["assign_chat_groups"],
            });
            finalReply = formatTextForWhatsApp(aiReply.replyText);
          } catch {
            finalReply = ocrResult.fallbackReplyText;
          }
        }
      }

      const replyBubbles = splitForWhatsAppBubbles(finalReply);
      await recordOutboundBubbles({
        conversationId: conv.id,
        senderType: "ai",
        bubbles: replyBubbles,
        replyToMessageId: primaryQuoteMessageId,
      });

      scheduleConversationMemoryRefresh(conv.id);

      return {
        conversationId: conv.id,
        shouldReply: true,
        quoteIncoming: true,
        replyText: finalReply,
        replyBubbles,
        attachments: [],
        mode: "ai_auto",
      };
    }
  }

  if (savedMedia && !effectiveBody) {
    const firstName = extractFirstName(conv.displayName);
    const sapaan = firstName ? `kak ${firstName}` : "kak";
    const mediaWord =
      savedMedia.messageType === "audio"
        ? "voice note-nya"
        : savedMedia.messageType === "video"
          ? "videonya"
          : savedMedia.messageType === "document"
            ? "filenya"
            : "fotonya";
    const ackReply = `Sip ${sapaan}, ${mediaWord} sudah masuk ya. Sebentar aku infoin ke admin biar dicek langsung.`;
    await recordOutboundBubbles({
      conversationId: conv.id,
      senderType: "ai",
      bubbles: [ackReply],
      replyToMessageId: primaryQuoteMessageId,
    });
    return {
      conversationId: conv.id,
      shouldReply: true,
      quoteIncoming: true,
      replyText: ackReply,
      replyBubbles: [ackReply],
      attachments: [],
      mode: "ai_auto",
    };
  }

  if (isPaymentClaimMessage(effectiveBody)) {
    const unpaidOrder = await findLatestUnpaidOrderForConversation(conv);
    if (unpaidOrder) {
      const firstName = extractFirstName(unpaidOrder.customer.fullNameKtp);
      const sapaan = firstName ? `kak ${firstName}` : "kak";
      const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
      const [recentPhoto] = await db
        .select({ id: waMessages.id })
        .from(waMessages)
        .where(
          and(
            eq(waMessages.conversationId, conv.id),
            eq(waMessages.direction, "inbound"),
            eq(waMessages.messageType, "image"),
            gte(waMessages.createdAt, tenMinutesAgo)
          )
        )
        .orderBy(desc(waMessages.id))
        .limit(1);

      const pendingReply = recentPhoto
        ? `Siap ${sapaan}, foto bukti transfer untuk *${unpaidOrder.bookingCode}* barusan sudah masuk ya, sebentar dicek admin dulu lalu langsung dikabari.`
        : `Siap ${sapaan}, boleh kirim screenshot bukti transfernya ke sini biar langsung kecek otomatis untuk *${unpaidOrder.bookingCode}*.`;
      const bubbles = splitForWhatsAppBubbles(pendingReply);
      await recordOutboundBubbles({
        conversationId: conv.id,
        senderType: "ai",
        bubbles,
        replyToMessageId: primaryQuoteMessageId,
      });

      void notifyOrderLifecycleEvent({
        orderId: unpaidOrder.id,
        event: "payment_claim",
      });

      return {
        conversationId: conv.id,
        shouldReply: true,
        quoteIncoming: true,
        replyText: pendingReply,
        replyBubbles: bubbles,
        attachments: [],
        mode: "ai_auto",
      };
    }
  }

  if (isInvoiceLinkRequest(effectiveBody)) {
    const latestOrder = await findLatestOrderForConversation(conv);
    if (latestOrder) {
      const invoice = await getOrderInvoiceData(
        latestOrder.id,
        input.requestOrigin
      );
      const firstName = extractFirstName(invoice.order.customer.fullNameKtp);
      const greeting = firstName
        ? `Ini detail pesanan dan link invoicenya ya kak ${firstName}:`
        : "Ini detail pesanan dan link invoicenya ya kak:";
      const invoiceLinkReply = `${greeting}\n\n${invoice.waInvoiceText}`;
      await recordOutboundBubbles({
        conversationId: conv.id,
        senderType: "ai",
        bubbles: [invoiceLinkReply],
        replyToMessageId: primaryQuoteMessageId,
      });

      return {
        conversationId: conv.id,
        shouldReply: true,
        quoteIncoming: true,
        replyText: invoiceLinkReply,
        replyBubbles: [invoiceLinkReply],
        attachments: [],
        mode: "ai_auto",
      };
    }
  }

  const qrisIntent = detectQrisPaymentRequest(effectiveBody);
  if (qrisIntent.requested) {
    const unpaidOrder = await findLatestUnpaidOrderForConversation(conv);
    if (unpaidOrder) {
      const invoice = await getOrderInvoiceData(
        unpaidOrder.id,
        input.requestOrigin
      );
      const selectedQris =
        qrisIntent.paymentMode === "dp"
          ? invoice.qrisOptions[0] ?? null
          : invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
            null;

      const firstName = extractFirstName(invoice.order.customer.fullNameKtp);
      const sapaan = firstName ? `kak ${firstName}` : "kak";

      if (selectedQris) {
        const replyLines = [
          `Ini QRIS *${invoice.order.bookingCode}* (${selectedQris.label}) sebesar *${formatRupiah(selectedQris.amount)}* a.n. *${selectedQris.merchantName}* ya ${sapaan}. Kalau sudah transfer, kirim buktinya ke sini.`,
        ];
        if (invoice.publicUrl) {
          replyLines.push(`Invoice:\n${invoice.publicUrl}`);
        }

        const replyText = replyLines.join("\n\n");
        const bubbles = splitForWhatsAppBubbles(replyText);
        const caption = `QRIS *${invoice.order.bookingCode}* (${selectedQris.label}) — *${formatRupiah(selectedQris.amount)}* (${selectedQris.merchantName})`;
        const attachments = [
          { imageDataUrl: selectedQris.dataUrl, caption },
        ];
        const replyNow = new Date();

        await recordOutboundBubbles({
          conversationId: conv.id,
          senderType: "ai",
          bubbles,
          replyToMessageId: primaryQuoteMessageId,
          baseTime: replyNow,
        });

        const savedQris = await saveDataUrlAsChatMedia(
          selectedQris.dataUrl,
          `qris-${invoice.order.bookingCode}.png`
        );

        await db.insert(waMessages).values({
          conversationId: conv.id,
          externalId: null,
          direction: "outbound",
          senderType: "ai",
          messageType: "image",
          body: caption,
          mediaUrl: savedQris.mediaUrl,
          mediaMimeType: savedQris.mimeType,
          mediaFileName: savedQris.displayFileName,
          deliveryStatus: "sent",
          errorMessage: null,
          createdAt: new Date(replyNow.getTime() + bubbles.length + 1),
        });

        return {
          conversationId: conv.id,
          shouldReply: true,
          quoteIncoming: true,
          replyText,
          replyBubbles: bubbles,
          attachments,
          mode: "ai_auto",
        };
      }
    }
  }

  const aiConfig = await getGeminiConfig();
  if (!aiConfig.autoReplyEnabled || !aiConfig.modelName) {
    return {
      conversationId: conv.id,
      shouldReply: false,
      replyText: null,
      replyBubbles: [],
      attachments: [],
      mode: "ai_auto",
    };
  }

  const recentRows = await db
    .select({
      direction: waMessages.direction,
      messageType: waMessages.messageType,
      body: waMessages.body,
      mediaFileName: waMessages.mediaFileName,
    })
    .from(waMessages)
    .where(eq(waMessages.conversationId, conv.id))
    .orderBy(desc(waMessages.createdAt), desc(waMessages.id))
    .limit(16 + batchItems.length);

  const history = recentRows
    .slice(batchItems.length)
    .reverse()
    .map((msg) => ({
      role: msg.direction === "inbound" ? ("user" as const) : ("model" as const),
      text: formatHistoryMessageText(msg),
    }))
    .filter((item) => item.text.length > 0);

  const aiReply = await generateRentalAiReply({
    prompt: effectiveBody,
    history,
    conversationId: conv.id,
    senderPhone: verifiedSenderPhone08,
    requestOrigin: input.requestOrigin,
    includeLiveContext: true,
    enableTools: true,
  });

  const formattedReply = formatTextForWhatsApp(aiReply.replyText);
  const replyBubbles = splitForWhatsAppBubbles(formattedReply);
  const attachments = aiReply.qrisAttachments.map((att) => ({
    imageDataUrl: att.imageDataUrl,
    caption: att.caption,
  }));

  const replyNow = new Date();
  await recordOutboundBubbles({
    conversationId: conv.id,
    senderType: "ai",
    bubbles: replyBubbles,
    replyToMessageId: primaryQuoteMessageId,
    baseTime: replyNow,
  });

  for (let i = 0; i < attachments.length; i += 1) {
    const savedAtt = await saveDataUrlAsChatMedia(
      attachments[i].imageDataUrl,
      `qris-ai-${i + 1}.png`
    );
    await db.insert(waMessages).values({
      conversationId: conv.id,
      externalId: null,
      direction: "outbound",
      senderType: "ai",
      messageType: "image",
      body: attachments[i].caption,
      mediaUrl: savedAtt.mediaUrl,
      mediaMimeType: savedAtt.mimeType,
      mediaFileName: savedAtt.displayFileName,
      deliveryStatus: "sent",
      errorMessage: null,
      createdAt: new Date(replyNow.getTime() + replyBubbles.length + i + 1),
    });
  }

  scheduleConversationMemoryRefresh(conv.id);

  return {
    conversationId: conv.id,
    shouldReply: true,
    quoteIncoming: true,
    replyText: formattedReply,
    replyBubbles,
    attachments,
    mode: "ai_auto",
  };
}
