import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ingestWaHistoryBatch,
  type WaHistoryChatInput,
  type WaHistoryMessageInput,
} from "@/services/whatsapp.service";

function isValidBotSecret(received: string | null): boolean {
  const expected = process.env.WA_BOT_SECRET?.trim() ?? "";
  if (!expected || !received) {
    return false;
  }
  const a = Buffer.from(received.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

const VALID_MESSAGE_TYPES = new Set([
  "text",
  "image",
  "video",
  "audio",
  "document",
]);

export async function POST(request: NextRequest) {
  if (!isValidBotSecret(request.headers.get("x-bot-secret"))) {
    return NextResponse.json(
      { error: "Bot secret tidak valid." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      chats?: unknown[];
      messages?: unknown[];
      isLatest?: unknown;
      totalChatsSynced?: unknown;
      totalMessagesSynced?: unknown;
    };

    const chats: WaHistoryChatInput[] = Array.isArray(body.chats)
      ? body.chats
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) && typeof item === "object"
          )
          .map((item) => ({
            waJid: String(item.waJid ?? "").trim(),
            phone: typeof item.phone === "string" ? item.phone : null,
            displayName:
              typeof item.displayName === "string" ? item.displayName : null,
            unreadCount:
              typeof item.unreadCount === "number" ? item.unreadCount : 0,
            lastMessageAtMs:
              typeof item.lastMessageAtMs === "number"
                ? item.lastMessageAtMs
                : null,
          }))
          .filter((item) => item.waJid.length > 0)
      : [];

    const messages: WaHistoryMessageInput[] = Array.isArray(body.messages)
      ? body.messages
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) && typeof item === "object"
          )
          .map((item) => {
            const rawType = String(item.messageType ?? "text");
            const messageType = VALID_MESSAGE_TYPES.has(rawType)
              ? (rawType as WaHistoryMessageInput["messageType"])
              : "text";
            return {
              waJid: String(item.waJid ?? "").trim(),
              senderPn:
                typeof item.senderPn === "string" ? item.senderPn : null,
              externalId:
                typeof item.externalId === "string" ? item.externalId : null,
              fromMe: Boolean(item.fromMe),
              timestampMs:
                typeof item.timestampMs === "number" &&
                Number.isFinite(item.timestampMs)
                  ? item.timestampMs
                  : Date.now(),
              messageType,
              body: String(item.body ?? ""),
              quotedExternalId:
                typeof item.quotedExternalId === "string"
                  ? item.quotedExternalId
                  : null,
              mediaMimeType:
                typeof item.mediaMimeType === "string"
                  ? item.mediaMimeType
                  : null,
              mediaFileName:
                typeof item.mediaFileName === "string"
                  ? item.mediaFileName
                  : null,
              pushName:
                typeof item.pushName === "string" ? item.pushName : null,
            };
          })
          .filter((item) => item.waJid.length > 0)
      : [];

    const result = await ingestWaHistoryBatch({
      chats,
      messages,
      isLatest: Boolean(body.isLatest),
      totalChatsSynced:
        typeof body.totalChatsSynced === "number"
          ? body.totalChatsSynced
          : undefined,
      totalMessagesSynced:
        typeof body.totalMessagesSynced === "number"
          ? body.totalMessagesSynced
          : undefined,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyinkronkan batch riwayat WhatsApp.",
      },
      { status: 400 }
    );
  }
}
