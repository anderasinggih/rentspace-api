import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const MEDIA_DIR = path.join(process.cwd(), "storage", "wa-media");
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/webm": "webm",
  "audio/wav": "wav",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "text/plain": "txt",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  pdf: "application/pdf",
  zip: "application/zip",
  txt: "text/plain",
};

function normalizeBaseMime(mimeType: string | null | undefined): string {
  return (mimeType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function resolveExtension(
  mimeType: string | null | undefined,
  originalName?: string | null
): string {
  const baseMime = normalizeBaseMime(mimeType);
  if (MIME_TO_EXT[baseMime]) {
    return MIME_TO_EXT[baseMime];
  }
  if (originalName) {
    const ext = path
      .extname(originalName)
      .replace(/^\./, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (ext.length >= 2 && ext.length <= 8) {
      return ext;
    }
  }
  return "bin";
}

export function inferMessageMediaType(
  mimeType: string | null | undefined
): "image" | "video" | "audio" | "document" {
  const baseMime = normalizeBaseMime(mimeType);
  if (baseMime.startsWith("image/")) {
    return "image";
  }
  if (baseMime.startsWith("video/")) {
    return "video";
  }
  if (baseMime.startsWith("audio/")) {
    return "audio";
  }
  return "document";
}

export async function saveChatMediaBuffer(input: {
  buffer: Buffer;
  mimeType?: string | null;
  originalName?: string | null;
}): Promise<{
  storedFileName: string;
  mediaUrl: string;
  mimeType: string;
  displayFileName: string;
}> {
  if (input.buffer.length === 0) {
    throw new Error("File media kosong.");
  }
  if (input.buffer.length > MAX_MEDIA_BYTES) {
    throw new Error("Ukuran media melebihi batas maksimal 25 MB.");
  }

  await fs.mkdir(MEDIA_DIR, { recursive: true });
  const ext = resolveExtension(input.mimeType, input.originalName);
  const id = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const storedFileName = `${id}.${ext}`;
  const fullPath = path.join(MEDIA_DIR, storedFileName);

  await fs.writeFile(fullPath, input.buffer);

  const cleanMime =
    (input.mimeType ?? "").trim() ||
    EXT_TO_MIME[ext] ||
    "application/octet-stream";
  const displayFileName =
    input.originalName?.trim().slice(0, 200) || storedFileName;

  return {
    storedFileName,
    mediaUrl: `/api/whatsapp/media/${storedFileName}`,
    mimeType: cleanMime.slice(0, 120),
    displayFileName,
  };
}

export async function saveDataUrlAsChatMedia(
  dataUrl: string,
  originalName?: string
): Promise<{
  storedFileName: string;
  mediaUrl: string;
  mimeType: string;
  displayFileName: string;
}> {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Format data URL media tidak valid.");
  }
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], "base64");
  return saveChatMediaBuffer({ buffer, mimeType, originalName });
}

export async function readChatMediaFile(fileName: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}> {
  const safeName = path.basename(fileName);
  if (
    !safeName ||
    safeName !== fileName ||
    !/^[a-zA-Z0-9._-]+$/.test(safeName)
  ) {
    throw new Error("Nama file media tidak valid.");
  }

  const fullPath = path.join(MEDIA_DIR, safeName);
  const buffer = await fs.readFile(fullPath);
  const ext = path.extname(safeName).replace(/^\./, "").toLowerCase();
  const mimeType = EXT_TO_MIME[ext] ?? "application/octet-stream";

  return {
    buffer,
    mimeType,
    fileName: safeName,
  };
}
