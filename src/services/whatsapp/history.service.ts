import "server-only";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { customers, waConversations, waMessages } from "@/db/schema";
import { isWaGroupJid } from "@/lib/route-slugs";
import { assertPositiveInt } from "@/lib/validation";
import { resolveActiveSenderPhone08 } from "@/lib/whatsapp-format";
import { recordActivity } from "../activity.service";
import { requestWaOlderHistory } from "../wa-gateway.service";
import type { WaHistoryChatInput, WaHistoryMessageInput } from "./types";

export async function ingestWaHistoryBatch(input: {
  chats: WaHistoryChatInput[];
  messages: WaHistoryMessageInput[];
  isLatest?: boolean;
  totalChatsSynced?: number;
  totalMessagesSynced?: number;
}): Promise<{ upsertedChats: number; insertedMessages: number }> {
  const now = new Date();
  const validChats = input.chats.filter(
    (c) =>
      c.waJid &&
      c.waJid !== "status@broadcast" &&
      !c.waJid.endsWith("@newsletter")
  );
  const validMessages = input.messages.filter(
    (m) =>
      m.waJid &&
      m.waJid !== "status@broadcast" &&
      !m.waJid.endsWith("@newsletter")
  );

  const allJids = Array.from(
    new Set([
      ...validChats.map((c) => c.waJid.trim()),
      ...validMessages.map((m) => m.waJid.trim()),
    ])
  ).filter(Boolean);

  if (allJids.length === 0) {
    return { upsertedChats: 0, insertedMessages: 0 };
  }

  const existingConvs = await db
    .select()
    .from(waConversations)
    .where(inArray(waConversations.waJid, allJids));
  const convByJid = new Map(existingConvs.map((c) => [c.waJid, c]));

  const chatMetaByJid = new Map<string, WaHistoryChatInput>();
  for (const chat of validChats) {
    chatMetaByJid.set(chat.waJid.trim(), chat);
  }

  const detectedPhones = new Set<string>();
  const latestMsgAtByJid = new Map<string, number>();
  const msgPushNameByJid = new Map<string, string>();
  const msgSenderPnByJid = new Map<string, string>();

  for (const msg of validMessages) {
    const jid = msg.waJid.trim();
    const prevMs = latestMsgAtByJid.get(jid) ?? 0;
    if (msg.timestampMs > prevMs) {
      latestMsgAtByJid.set(jid, msg.timestampMs);
    }
    if (!msg.fromMe && msg.pushName && !msgPushNameByJid.has(jid)) {
      msgPushNameByJid.set(jid, msg.pushName.trim());
    }
    if (msg.senderPn && !msgSenderPnByJid.has(jid)) {
      msgSenderPnByJid.set(jid, msg.senderPn);
    }
  }

  for (const jid of allJids) {
    if (isWaGroupJid(jid)) {
      continue;
    }
    const meta = chatMetaByJid.get(jid);
    const resolved08 =
      resolveActiveSenderPhone08(jid, meta?.phone ?? msgSenderPnByJid.get(jid)) ??
      null;
    if (resolved08) {
      detectedPhones.add(resolved08);
    }
  }

  const matchedCustomers =
    detectedPhones.size > 0
      ? await db
          .select({ id: customers.id, phone: customers.phone })
          .from(customers)
          .where(inArray(customers.phone, Array.from(detectedPhones)))
      : [];
  const customerIdByPhone = new Map(
    matchedCustomers.map((c) => [c.phone, c.id])
  );

  let upsertedChats = 0;
  for (const jid of allJids) {
    const isGroup = isWaGroupJid(jid);
    const meta = chatMetaByJid.get(jid);
    const detectedPhone08 = isGroup
      ? null
      : resolveActiveSenderPhone08(
          jid,
          meta?.phone ?? msgSenderPnByJid.get(jid)
        );
    const fallbackPhone =
      detectedPhone08 ??
      meta?.phone?.replace(/\D+/g, "").slice(0, 24) ??
      jid.split("@")[0]?.slice(0, 24) ??
      "unknown";
    const resolvedDisplayName =
      meta?.displayName?.trim() ||
      (!isGroup ? msgPushNameByJid.get(jid) : null) ||
      null;
    const candidateMs = Math.max(
      meta?.lastMessageAtMs ?? 0,
      latestMsgAtByJid.get(jid) ?? 0
    );
    const candidateLastAt = candidateMs > 0 ? new Date(candidateMs) : now;
    const matchedCustomerId =
      !isGroup && detectedPhone08
        ? customerIdByPhone.get(detectedPhone08) ?? null
        : null;

    const existing = convByJid.get(jid);
    if (!existing) {
      const [inserted] = await db
        .insert(waConversations)
        .values({
          customerId: matchedCustomerId,
          waJid: jid,
          phone: fallbackPhone,
          displayName: resolvedDisplayName,
          mode: isGroup ? "human_takeover" : "ai_auto",
          humanTakeoverUntil: null,
          lastMessageAt: candidateLastAt,
          unreadCount: Math.max(0, Math.floor(meta?.unreadCount ?? 0)),
          createdAt: candidateLastAt,
          updatedAt: now,
        })
        .$returningId();

      convByJid.set(jid, {
        id: inserted.id,
        customerId: matchedCustomerId,
        branchId: null,
        waJid: jid,
        phone: fallbackPhone,
        displayName: resolvedDisplayName,
        avatarUrl: null,
        mode: isGroup ? "human_takeover" : "ai_auto",
        humanTakeoverUntil: null,
        isPinned: false,
        isMarkedUnread: false,
        adminNotes: null,
        aiMemoryNotes: null,
        aiMemoryLastMessageId: null,
        aiMemoryUpdatedAt: null,
        lastMessageAt: candidateLastAt,
        unreadCount: Math.max(0, Math.floor(meta?.unreadCount ?? 0)),
        createdAt: candidateLastAt,
        updatedAt: now,
      });
      upsertedChats += 1;
    } else {
      const nextPhone =
        detectedPhone08 && existing.phone !== detectedPhone08
          ? detectedPhone08
          : existing.phone;
      const nextCustomerId = existing.customerId ?? matchedCustomerId;
      const nextDisplayName =
        isGroup && meta?.displayName?.trim()
          ? meta.displayName.trim()
          : existing.displayName || resolvedDisplayName;
      const nextLastAt =
        candidateLastAt.getTime() > existing.lastMessageAt.getTime()
          ? candidateLastAt
          : existing.lastMessageAt;

      if (
        nextPhone !== existing.phone ||
        nextCustomerId !== existing.customerId ||
        nextDisplayName !== existing.displayName ||
        nextLastAt.getTime() !== existing.lastMessageAt.getTime()
      ) {
        await db
          .update(waConversations)
          .set({
            phone: nextPhone,
            customerId: nextCustomerId,
            displayName: nextDisplayName,
            lastMessageAt: nextLastAt,
            updatedAt: now,
          })
          .where(eq(waConversations.id, existing.id));
        convByJid.set(jid, {
          ...existing,
          phone: nextPhone,
          customerId: nextCustomerId,
          displayName: nextDisplayName,
          lastMessageAt: nextLastAt,
        });
        upsertedChats += 1;
      }
    }
  }

  let insertedMessages = 0;
  const rowsToInsert: Array<typeof waMessages.$inferInsert> = [];

  for (const msg of validMessages) {
    const conv = convByJid.get(msg.waJid.trim());
    if (!conv) {
      continue;
    }
    const cleanBody = msg.body.trim();
    const isMedia = msg.messageType !== "text";
    if (!cleanBody && !isMedia) {
      continue;
    }

    const msgDate =
      Number.isFinite(msg.timestampMs) && msg.timestampMs > 0
        ? new Date(msg.timestampMs)
        : now;

    rowsToInsert.push({
      conversationId: conv.id,
      externalId: msg.externalId ? msg.externalId.slice(0, 160) : null,
      replyToMessageId: null,
      direction: msg.fromMe ? "outbound" : "inbound",
      senderType: msg.fromMe ? "admin" : "customer",
      messageType: msg.messageType,
      body: cleanBody,
      mediaUrl: null,
      mediaMimeType: msg.mediaMimeType ? msg.mediaMimeType.slice(0, 120) : null,
      mediaFileName: msg.mediaFileName ? msg.mediaFileName.slice(0, 255) : null,
      deliveryStatus: msg.fromMe ? "sent" : "delivered",
      errorMessage: null,
      createdAt: msgDate,
    });
  }

  if (rowsToInsert.length > 0) {
    const chunkSize = 100;
    for (let i = 0; i < rowsToInsert.length; i += chunkSize) {
      const chunk = rowsToInsert.slice(i, i + chunkSize);
      const result = await db.insert(waMessages).ignore().values(chunk);
      const affected =
        (result as unknown as [{ affectedRows?: number }])?.[0]
          ?.affectedRows ?? chunk.length;
      insertedMessages += Number(affected);
    }
  }

  if (input.isLatest) {
    await recordActivity({
      actorType: "system",
      actorName: "WhatsApp Sync",
      module: "chat",
      action: "chat.history_synced",
      entityType: "whatsapp",
      entityId: "history-sync",
      entityLabel: "Live Chat WA",
      entityHref: "/chat",
      summary: `Sinkronisasi riwayat WhatsApp selesai (${input.totalChatsSynced ?? upsertedChats} chat, ${input.totalMessagesSynced ?? insertedMessages} pesan)`,
    });
  }

  return { upsertedChats, insertedMessages };
}

export async function requestOlderMessagesForConversation(
  conversationId: number
): Promise<{ requestId: string | null }> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  const [conv] = await db
    .select({ id: waConversations.id, waJid: waConversations.waJid })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const [oldest] = await db
    .select({
      externalId: waMessages.externalId,
      direction: waMessages.direction,
      createdAt: waMessages.createdAt,
    })
    .from(waMessages)
    .where(
      and(
        eq(waMessages.conversationId, conv.id),
        isNotNull(waMessages.externalId)
      )
    )
    .orderBy(asc(waMessages.createdAt), asc(waMessages.id))
    .limit(1);

  if (!oldest || !oldest.externalId) {
    throw new Error(
      "Belum ada pesan WhatsApp dengan ID acuan untuk memuat riwayat lebih lama."
    );
  }

  return requestWaOlderHistory({
    target: conv.waJid,
    oldestExternalId: oldest.externalId,
    oldestFromMe: oldest.direction === "outbound",
    oldestTimestampMs: oldest.createdAt.getTime(),
    count: 50,
  });
}
