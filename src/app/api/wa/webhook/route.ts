import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { PaymentProofForensicsInput } from "@/lib/payment-fraud-scorer";
import { handleInboundWaWebhook } from "@/services/whatsapp.service";

function parseForensicsObject(raw: unknown): PaymentProofForensicsInput | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const tags = Array.isArray(obj.detectedEditorTags)
    ? obj.detectedEditorTags
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];

  return {
    dHash: typeof obj.dHash === "string" ? obj.dHash : null,
    width: typeof obj.width === "number" ? obj.width : null,
    height: typeof obj.height === "number" ? obj.height : null,
    format: typeof obj.format === "string" ? obj.format : null,
    fileSize: typeof obj.fileSize === "number" ? obj.fileSize : null,
    detectedEditorTags: tags,
    backgroundPatchAnomaly: obj.backgroundPatchAnomaly === true,
    maxPatchDelta:
      typeof obj.maxPatchDelta === "number" ? obj.maxPatchDelta : 0,
    avgWordConfidence:
      typeof obj.avgWordConfidence === "number" ? obj.avgWordConfidence : null,
    nominalWordConfidence:
      typeof obj.nominalWordConfidence === "number"
        ? obj.nominalWordConfidence
        : null,
  };
}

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
      senderPn?: unknown;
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
      forensics?: unknown;
      batch?: Array<{
        body?: unknown;
        externalId?: unknown;
        quotedExternalId?: unknown;
        media?: {
          type?: unknown;
          mimeType?: unknown;
          fileName?: unknown;
          base64?: unknown;
        } | null;
        ocrText?: unknown;
        ocrConfidence?: unknown;
        forensics?: unknown;
      }>;
    };

    const forwardedProto = request.headers.get("x-forwarded-proto");
    const forwardedHost = request.headers.get("x-forwarded-host");
    const requestOrigin =
      forwardedProto && forwardedHost
        ? `${forwardedProto}://${forwardedHost}`
        : request.nextUrl.origin;

    const validMediaTypes = new Set(["image", "video", "audio", "document"]);
    const parseMediaObject = (
      rawMedia:
        | {
            type?: unknown;
            mimeType?: unknown;
            fileName?: unknown;
            base64?: unknown;
          }
        | null
        | undefined
    ) =>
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

    const parsedMedia = parseMediaObject(payload.media);
    const parsedBatch = Array.isArray(payload.batch)
      ? payload.batch.map((item) => ({
          body: String(item.body ?? ""),
          externalId:
            typeof item.externalId === "string" ? item.externalId : null,
          quotedExternalId:
            typeof item.quotedExternalId === "string"
              ? item.quotedExternalId
              : null,
          media: parseMediaObject(item.media),
          ocrText: typeof item.ocrText === "string" ? item.ocrText : null,
          ocrConfidence:
            typeof item.ocrConfidence === "number" ? item.ocrConfidence : null,
          forensics: parseForensicsObject(item.forensics),
        }))
      : undefined;

    const result = await handleInboundWaWebhook({
      waJid: String(payload.waJid ?? ""),
      senderPn:
        typeof payload.senderPn === "string" ? payload.senderPn : null,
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
      forensics: parseForensicsObject(payload.forensics),
      batch: parsedBatch,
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
