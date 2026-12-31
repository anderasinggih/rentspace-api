import "server-only";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { waConversations, waMessages } from "@/db/schema";
import {
  buildConversationMemoryCompactionPrompt,
  normalizeConversationMemoryNotes,
  type MemoryTranscriptMessage,
} from "@/lib/conversation-memory";
import { isWaGroupJid } from "@/lib/route-slugs";
import { assertPositiveInt } from "@/lib/validation";
import { hydrateConversations } from "./db-hydrate.service";
import { getGeminiConfig, runGeminiPromptWithFailover } from "./gemini.service";

const inflightMemoryUpdates = new Set<number>();

function formatMessageForMemoryTranscript(msg: {
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "admin" | "system";
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  mediaFileName: string | null;
}): MemoryTranscriptMessage | null {
  const senderLabel =
    msg.direction === "inbound"
      ? "Pelanggan"
      : msg.senderType === "admin"
        ? "Admin"
        : msg.senderType === "system"
          ? "Sistem"
          : "CS AI";

  const cleanBody = msg.body.replace(/\s+/g, " ").trim().slice(0, 320);

  if (msg.messageType === "text") {
    if (!cleanBody) {
      return null;
    }
    return { senderLabel, text: cleanBody };
  }

  const mediaTag =
    msg.messageType === "image"
      ? "Foto"
      : msg.messageType === "video"
        ? "Video"
        : msg.messageType === "audio"
          ? "Voice Note"
          : msg.mediaFileName
            ? `Dokumen: ${msg.mediaFileName}`
            : "Dokumen";

  return {
    senderLabel,
    text: cleanBody ? `[${mediaTag}] ${cleanBody}` : `[${mediaTag}]`,
  };
}

export async function refreshConversationMemory(
  conversationId: number,
  options?: { force?: boolean }
): Promise<{
  aiMemoryNotes: string | null;
  aiMemoryUpdatedAt: string | null;
  processedMessages: number;
}> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  const force = Boolean(options?.force);

  const [conv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1)
    .then(hydrateConversations);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  if (isWaGroupJid(conv.waJid)) {
    return {
      aiMemoryNotes: conv.aiMemoryNotes ?? null,
      aiMemoryUpdatedAt: conv.aiMemoryUpdatedAt
        ? conv.aiMemoryUpdatedAt.toISOString()
        : null,
      processedMessages: 0,
    };
  }

  const config = await getGeminiConfig();
  if (!config.modelName) {
    if (force) {
      throw new Error(
        "Nama Model Gemini AI belum dikonfigurasi di Pengaturan > Gemini AI."
      );
    }
    return {
      aiMemoryNotes: conv.aiMemoryNotes ?? null,
      aiMemoryUpdatedAt: conv.aiMemoryUpdatedAt
        ? conv.aiMemoryUpdatedAt.toISOString()
        : null,
      processedMessages: 0,
    };
  }

  if (inflightMemoryUpdates.has(id)) {
    return {
      aiMemoryNotes: conv.aiMemoryNotes ?? null,
      aiMemoryUpdatedAt: conv.aiMemoryUpdatedAt
        ? conv.aiMemoryUpdatedAt.toISOString()
        : null,
      processedMessages: 0,
    };
  }

  inflightMemoryUpdates.add(id);
  try {
    const rawRows =
      force || !conv.aiMemoryLastMessageId
        ? (
            await db
              .select({
                id: waMessages.id,
                direction: waMessages.direction,
                senderType: waMessages.senderType,
                messageType: waMessages.messageType,
                body: waMessages.body,
                mediaFileName: waMessages.mediaFileName,
              })
              .from(waMessages)
              .where(eq(waMessages.conversationId, id))
              .orderBy(desc(waMessages.id))
              .limit(24)
          ).reverse()
        : await db
            .select({
              id: waMessages.id,
              direction: waMessages.direction,
              senderType: waMessages.senderType,
              messageType: waMessages.messageType,
              body: waMessages.body,
              mediaFileName: waMessages.mediaFileName,
            })
            .from(waMessages)
            .where(
              and(
                eq(waMessages.conversationId, id),
                gt(waMessages.id, conv.aiMemoryLastMessageId)
              )
            )
            .orderBy(asc(waMessages.id))
            .limit(20);

    if (rawRows.length === 0) {
      return {
        aiMemoryNotes: conv.aiMemoryNotes ?? null,
        aiMemoryUpdatedAt: conv.aiMemoryUpdatedAt
          ? conv.aiMemoryUpdatedAt.toISOString()
          : null,
        processedMessages: 0,
      };
    }

    const latestMessageId = rawRows[rawRows.length - 1].id;
    const transcript = rawRows
      .map(formatMessageForMemoryTranscript)
      .filter((item): item is MemoryTranscriptMessage => item !== null);

    if (transcript.length === 0) {
      await db
        .update(waConversations)
        .set({ aiMemoryLastMessageId: latestMessageId })
        .where(eq(waConversations.id, id));
      return {
        aiMemoryNotes: conv.aiMemoryNotes ?? null,
        aiMemoryUpdatedAt: conv.aiMemoryUpdatedAt
          ? conv.aiMemoryUpdatedAt.toISOString()
          : null,
        processedMessages: 0,
      };
    }

    const customerName =
      conv.customer?.fullNameKtp ?? conv.displayName ?? conv.phone;
    const { systemInstruction, prompt } =
      buildConversationMemoryCompactionPrompt({
        currentMemory: force ? null : (conv.aiMemoryNotes ?? null),
        newMessages: transcript,
        customerName,
      });

    const aiResponse = await runGeminiPromptWithFailover({
      systemInstruction,
      prompt,
      maxOutputTokens: 320,
      conversationId: id,
    });

    const normalizedNotes = normalizeConversationMemoryNotes(aiResponse.text);
    const now = new Date();

    await db
      .update(waConversations)
      .set({
        aiMemoryNotes: normalizedNotes,
        aiMemoryLastMessageId: latestMessageId,
        aiMemoryUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(waConversations.id, id));

    return {
      aiMemoryNotes: normalizedNotes,
      aiMemoryUpdatedAt: now.toISOString(),
      processedMessages: transcript.length,
    };
  } finally {
    inflightMemoryUpdates.delete(id);
  }
}

export function scheduleConversationMemoryRefresh(
  conversationId: number
): void {
  void refreshConversationMemory(conversationId).catch((error) => {
    console.error(
      `[ConversationMemory] Gagal memperbarui memori chat #${conversationId}:`,
      error instanceof Error ? error.message : String(error)
    );
  });
}

export async function updateConversationMemoryManual(
  conversationId: number,
  rawNotes: string | null
): Promise<{
  aiMemoryNotes: string | null;
  aiMemoryUpdatedAt: string | null;
}> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  const [existing] = await db
    .select({ id: waConversations.id })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const normalizedNotes = normalizeConversationMemoryNotes(rawNotes);
  const [latestMsg] = await db
    .select({ id: waMessages.id })
    .from(waMessages)
    .where(eq(waMessages.conversationId, id))
    .orderBy(desc(waMessages.id))
    .limit(1);

  const now = new Date();
  await db
    .update(waConversations)
    .set({
      aiMemoryNotes: normalizedNotes,
      aiMemoryLastMessageId: latestMsg?.id ?? null,
      aiMemoryUpdatedAt: normalizedNotes ? now : null,
      updatedAt: now,
    })
    .where(eq(waConversations.id, id));

  return {
    aiMemoryNotes: normalizedNotes,
    aiMemoryUpdatedAt: normalizedNotes ? now.toISOString() : null,
  };
}
