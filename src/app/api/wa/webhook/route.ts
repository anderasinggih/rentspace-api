import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { handleInboundWaWebhook } from "@/services/whatsapp.service";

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

export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-bot-secret");
  if (!isValidBotSecret(secret)) {
    return NextResponse.json(
      { error: "Bot secret tidak valid." },
      { status: 401 }
    );
  }

  try {
    const payload = (await request.json()) as {
      waJid?: unknown;
      body?: unknown;
      pushName?: unknown;
      externalId?: unknown;
      quotedExternalId?: unknown;
      fromMe?: unknown;
      media?: {
        type?: unknown;
        mimeType?: unknown;
        fileName?: unknown;
        base64?: unknown;
      } | null;
      ocrText?: unknown;
      ocrConfidence?: unknown;
    };

    const forwardedProto = request.headers.get("x-forwarded-proto");
    const forwardedHost = request.headers.get("x-forwarded-host");
    const requestOrigin =
      forwardedProto && forwardedHost
        ? `${forwardedProto}://${forwardedHost}`
        : request.nextUrl.origin;

    const rawMedia = payload.media;
    const validMediaTypes = new Set(["image", "video", "audio", "document"]);
    const parsedMedia =
      rawMedia &&
      typeof rawMedia.type === "string" &&
      validMediaTypes.has(rawMedia.type) &&
      typeof rawMedia.base64 === "string" &&
      rawMedia.base64.length > 0
        ? {
            type: rawMedia.type as "image" | "video" | "audio" | "document",
            mimeType:
              typeof rawMedia.mimeType === "string" ? rawMedia.mimeType : null,
            fileName:
              typeof rawMedia.fileName === "string" ? rawMedia.fileName : null,
            base64: rawMedia.base64,
          }
        : null;

    const result = await handleInboundWaWebhook({
      waJid: String(payload.waJid ?? ""),
      body: String(payload.body ?? ""),
      pushName:
        typeof payload.pushName === "string" ? payload.pushName : null,
      externalId:
        typeof payload.externalId === "string" ? payload.externalId : null,
      quotedExternalId:
        typeof payload.quotedExternalId === "string"
          ? payload.quotedExternalId
          : null,
      fromMe: Boolean(payload.fromMe),
      media: parsedMedia,
      ocrText: typeof payload.ocrText === "string" ? payload.ocrText : null,
      ocrConfidence:
        typeof payload.ocrConfidence === "number" ? payload.ocrConfidence : null,
      requestOrigin,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memproses webhook WhatsApp.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
