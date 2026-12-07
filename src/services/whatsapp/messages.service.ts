import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { waConversations, waMessages } from "@/db/schema";
import {
  inferMessageMediaType,
  saveChatMediaBuffer,
  saveDataUrlAsChatMedia,
} from "@/lib/media-storage";
import { isWaGroupJid } from "@/lib/route-slugs";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { parseAdminValidateCommand } from "@/lib/whatsapp-format";
import { scheduleConversationMemoryRefresh } from "../conversation-memory.service";
import { getOrderInvoiceData } from "../invoice.service";
import {
  revokeWaMessage,
  sendWaImageMessage,
  sendWaMediaMessage,
  sendWaTextMessage,
} from "../wa-gateway.service";
import {
  executeAdminValidateCommand,
  getTakeoverDeadlineFromSettings,
} from "./shared";
import type { WaMessageView } from "./types";

async function findReplyTarget(
  conversationId: number,
  replyToMessageId?: number | null
) {
  if (!replyToMessageId) {
    return null;
  }
  const targetId = assertPositiveInt(replyToMessageId, "ID pesan kutipan");
  const [found] = await db
    .select({
      id: waMessages.id,
      externalId: waMessages.externalId,
      direction: waMessages.direction,
      senderType: waMessages.senderType,
      body: waMessages.body,
    })
    .from(waMessages)
    .where(
      and(
        eq(waMessages.id, targetId),
        eq(waMessages.conversationId, conversationId)
      )
    )
    .limit(1);
  if (!found) {
    throw new Error("Pesan yang akan dibalas tidak ditemukan.");
  }
  return found;
}

export async function toggleMessageStar(
  messageId: number,
  isStarred: boolean
): Promise<{ id: number; conversationId: number; isStarred: boolean }> {
  const id = assertPositiveInt(messageId, "ID pesan");
  const [existing] = await db
    .select({
      id: waMessages.id,
      conversationId: waMessages.conversationId,
    })
    .from(waMessages)
    .where(eq(waMessages.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Pesan WhatsApp tidak ditemukan.");
  }

  await db
    .update(waMessages)
    .set({ isStarred })
    .where(eq(waMessages.id, id));

  return {
    id: existing.id,
    conversationId: existing.conversationId,
    isStarred,
  };
}

export async function deleteWaMessage(
  messageId: number,
  scope: "me" | "everyone"
): Promise<{ id: number; conversationId: number; scope: "me" | "everyone" }> {
  const id = assertPositiveInt(messageId, "ID pesan");
  const [existing] = await db
    .select({
      id: waMessages.id,
      conversationId: waMessages.conversationId,
      externalId: waMessages.externalId,
      direction: waMessages.direction,
    })
    .from(waMessages)
    .where(eq(waMessages.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Pesan WhatsApp tidak ditemukan.");
  }

  if (scope === "everyone") {
    if (existing.direction !== "outbound" || !existing.externalId) {
      throw new Error(
        "Hapus untuk semua orang hanya berlaku untuk pesan keluar yang sudah terkirim ke WhatsApp."
      );
    }

    const [conv] = await db
      .select({ waJid: waConversations.waJid })
      .from(waConversations)
      .where(eq(waConversations.id, existing.conversationId))
      .limit(1);

    if (!conv) {
      throw new Error("Percakapan WhatsApp tidak ditemukan.");
    }

    await revokeWaMessage({
      target: conv.waJid,
      externalId: existing.externalId,
      fromMe: true,
    });
  }

  await db.delete(waMessages).where(eq(waMessages.id, id));

  const [latestRemaining] = await db
    .select({ createdAt: waMessages.createdAt })
    .from(waMessages)
    .where(eq(waMessages.conversationId, existing.conversationId))
    .orderBy(desc(waMessages.createdAt), desc(waMessages.id))
    .limit(1);

  if (latestRemaining) {
    await db
      .update(waConversations)
      .set({
        lastMessageAt: latestRemaining.createdAt,
        updatedAt: new Date(),
      })
      .where(eq(waConversations.id, existing.conversationId));
  }

  return {
    id: existing.id,
    conversationId: existing.conversationId,
    scope,
  };
}

export async function sendAdminChatMessage(input: {
  conversationId: number;
  text: string;
  replyToMessageId?: number | null;
  requestOrigin?: string | null;
}): Promise<WaMessageView> {
  const conversationId = assertPositiveInt(
    input.conversationId,
    "ID percakapan"
  );
  const text = assertNonEmpty(input.text, "Isi pesan");

  const [conv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const replyTarget = await findReplyTarget(
    conversationId,
    input.replyToMessageId
  );

  let outgoingText = text;
  const validateCmd = parseAdminValidateCommand(text);
  if (validateCmd.isValidateCommand) {
    const validated = await executeAdminValidateCommand({
      conv,
      command: validateCmd,
      actorName: "Admin Live Chat",
      requestOrigin: input.requestOrigin,
    });
    outgoingText = validated.confirmationText;
  }

  const now = new Date();
  const [inserted] = await db
    .insert(waMessages)
    .values({
      conversationId,
      externalId: null,
      replyToMessageId: replyTarget?.id ?? null,
      direction: "outbound",
      senderType: "admin",
      messageType: "text",
      body: outgoingText,
      mediaUrl: null,
      deliveryStatus: "queued",
      errorMessage: null,
      createdAt: now,
    })
    .$returningId();

  try {
    const sent = await sendWaTextMessage({
      target: conv.waJid,
      text: outgoingText,
      quoted: replyTarget?.externalId
        ? {
            externalId: replyTarget.externalId,
            fromMe: replyTarget.direction === "outbound",
            body: replyTarget.body,
          }
        : null,
    });
    const takeoverUntil = await getTakeoverDeadlineFromSettings(now);
    await Promise.all([
      db
        .update(waMessages)
        .set({
          externalId: sent.externalId,
          deliveryStatus: "sent",
          errorMessage: null,
        })
        .where(eq(waMessages.id, inserted.id)),
      db
        .update(waConversations)
        .set({
          mode: "human_takeover",
          humanTakeoverUntil: takeoverUntil,
          isMarkedUnread: false,
          lastMessageAt: now,
          unreadCount: 0,
          updatedAt: now,
        })
        .where(eq(waConversations.id, conversationId)),
    ]);

    if (!isWaGroupJid(conv.waJid)) {
      scheduleConversationMemoryRefresh(conversationId);
    }

    return {
      id: inserted.id,
      conversationId,
      externalId: sent.externalId,
      replyToMessageId: replyTarget?.id ?? null,
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            senderType: replyTarget.senderType,
            body: replyTarget.body,
          }
        : null,
      direction: "outbound",
      senderType: "admin",
      messageType: "text",
      body: outgoingText,
      mediaUrl: null,
      mediaMimeType: null,
      mediaFileName: null,
      isStarred: false,
      deliveryStatus: "sent",
      errorMessage: null,
      createdAt: now.toISOString(),
    };
  } catch (error) {
    const errMessage =
      error instanceof Error ? error.message : "Gagal mengirim pesan WhatsApp.";
    await db
      .update(waMessages)
      .set({
        deliveryStatus: "failed",
        errorMessage: errMessage,
      })
      .where(eq(waMessages.id, inserted.id));
    throw new Error(errMessage);
  }
}

export async function sendAdminMediaMessage(input: {
  conversationId: number;
  buffer: Buffer;
  mimeType?: string | null;
  fileName?: string | null;
  caption?: string;
  ptt?: boolean;
  replyToMessageId?: number | null;
}): Promise<WaMessageView> {
  const conversationId = assertPositiveInt(
    input.conversationId,
    "ID percakapan"
  );

  const [conv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const replyTarget = await findReplyTarget(
    conversationId,
    input.replyToMessageId
  );

  const saved = await saveChatMediaBuffer({
    buffer: input.buffer,
    mimeType: input.mimeType,
    originalName: input.fileName,
  });
  const mediaType = input.ptt
    ? "audio"
    : inferMessageMediaType(saved.mimeType);
  const caption = (input.caption ?? "").trim();
  const now = new Date();

  const [inserted] = await db
    .insert(waMessages)
    .values({
      conversationId,
      externalId: null,
      replyToMessageId: replyTarget?.id ?? null,
      direction: "outbound",
      senderType: "admin",
      messageType: mediaType,
      body: caption,
      mediaUrl: saved.mediaUrl,
      mediaMimeType: saved.mimeType,
      mediaFileName: saved.displayFileName,
      deliveryStatus: "queued",
      errorMessage: null,
      createdAt: now,
    })
    .$returningId();

  try {
    const sent = await sendWaMediaMessage({
      target: conv.waJid,
      mediaType,
      buffer: input.buffer,
      mimeType: saved.mimeType,
      fileName: saved.displayFileName,
      caption,
      ptt: Boolean(input.ptt),
      quoted: replyTarget?.externalId
        ? {
            externalId: replyTarget.externalId,
            fromMe: replyTarget.direction === "outbound",
            body: replyTarget.body,
          }
        : null,
    });

    const takeoverUntil = await getTakeoverDeadlineFromSettings(now);
    await Promise.all([
      db
        .update(waMessages)
        .set({
          externalId: sent.externalId,
          deliveryStatus: "sent",
          errorMessage: null,
        })
        .where(eq(waMessages.id, inserted.id)),
      db
        .update(waConversations)
        .set({
          mode: "human_takeover",
          humanTakeoverUntil: takeoverUntil,
          isMarkedUnread: false,
          lastMessageAt: now,
          unreadCount: 0,
          updatedAt: now,
        })
        .where(eq(waConversations.id, conversationId)),
    ]);

    if (!isWaGroupJid(conv.waJid)) {
      scheduleConversationMemoryRefresh(conversationId);
    }

    return {
      id: inserted.id,
      conversationId,
      externalId: sent.externalId,
      replyToMessageId: replyTarget?.id ?? null,
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            senderType: replyTarget.senderType,
            body: replyTarget.body,
          }
        : null,
      direction: "outbound",
      senderType: "admin",
      messageType: mediaType,
      body: caption,
      mediaUrl: saved.mediaUrl,
      mediaMimeType: saved.mimeType,
      mediaFileName: saved.displayFileName,
      isStarred: false,
      deliveryStatus: "sent",
      errorMessage: null,
      createdAt: now.toISOString(),
    };
  } catch (error) {
    const errMessage =
      error instanceof Error ? error.message : "Gagal mengirim media WhatsApp.";
    await db
      .update(waMessages)
      .set({
        deliveryStatus: "failed",
        errorMessage: errMessage,
      })
      .where(eq(waMessages.id, inserted.id));
    throw new Error(errMessage);
  }
}

export async function sendOrderInvoiceToChat(input: {
  conversationId: number;
  orderId: number;
  qrisIndex?: number;
  requestOrigin?: string | null;
}): Promise<{ sentQris: boolean }> {
  const conversationId = assertPositiveInt(
    input.conversationId,
    "ID percakapan"
  );
  const orderId = assertPositiveInt(input.orderId, "ID transaksi");

  const [conv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.id, conversationId))
    .limit(1);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const invoice = await getOrderInvoiceData(orderId, input.requestOrigin);
  await sendAdminChatMessage({
    conversationId,
    text: invoice.waInvoiceText,
  });

  const qrisOption =
    invoice.qrisOptions[
      input.qrisIndex ?? Math.max(0, invoice.qrisOptions.length - 1)
    ] ?? null;

  if (!qrisOption) {
    return { sentQris: false };
  }

  const caption = `QRIS Dinamis ${invoice.order.bookingCode} (${qrisOption.label}) — Rp${qrisOption.amount.toLocaleString("id-ID")} · ${qrisOption.merchantName}`;
  const savedQris = await saveDataUrlAsChatMedia(
    qrisOption.dataUrl,
    `qris-${invoice.order.bookingCode}.png`
  );
  const now = new Date();
  const [imgMsg] = await db
    .insert(waMessages)
    .values({
      conversationId,
      externalId: null,
      direction: "outbound",
      senderType: "admin",
      messageType: "image",
      body: caption,
      mediaUrl: savedQris.mediaUrl,
      mediaMimeType: savedQris.mimeType,
      mediaFileName: savedQris.displayFileName,
      deliveryStatus: "queued",
      errorMessage: null,
      createdAt: now,
    })
    .$returningId();

  try {
    const sentImg = await sendWaImageMessage({
      target: conv.waJid,
      imageDataUrl: qrisOption.dataUrl,
      caption,
    });
    await db
      .update(waMessages)
      .set({
        externalId: sentImg.externalId,
        deliveryStatus: "sent",
      })
      .where(eq(waMessages.id, imgMsg.id));
    return { sentQris: true };
  } catch (error) {
    const errMessage =
      error instanceof Error ? error.message : "Gagal mengirim gambar QRIS.";
    await db
      .update(waMessages)
      .set({
        deliveryStatus: "failed",
        errorMessage: errMessage,
      })
      .where(eq(waMessages.id, imgMsg.id));
    throw new Error(errMessage);
  }
}
