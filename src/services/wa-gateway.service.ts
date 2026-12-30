import "server-only";
import { phone08ToWaJid } from "@/lib/whatsapp-format";

export interface WaHistorySyncStatus {
  status: "idle" | "syncing" | "completed";
  progress: number | null;
  totalChatsSynced: number;
  totalMessagesSynced: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface WaBotStatusView {
  status: "open" | "connecting" | "close" | "offline";
  qrDataUrl: string | null;
  phone: string | null;
  pushName: string | null;
  historySync?: WaHistorySyncStatus | null;
  error: string | null;
}

function getGatewayConfig(): { baseUrl: string; secret: string } {
  const baseUrl = process.env.WA_BOT_URL?.trim().replace(/\/+$/, "") ?? "";
  const secret = process.env.WA_BOT_SECRET?.trim() ?? "";

  if (!baseUrl) {
    throw new Error("Environment variable WA_BOT_URL belum dikonfigurasi.");
  }
  if (!secret) {
    throw new Error("Environment variable WA_BOT_SECRET belum dikonfigurasi.");
  }

  return { baseUrl, secret };
}

async function callGateway<T>(
  path: string,
  options: {
    method: "GET" | "POST";
    body?: Record<string, unknown>;
    timeoutMs?: number;
  }
): Promise<T> {
  const { baseUrl, secret } = getGatewayConfig();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 15_000
  );

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method,
      headers: {
        "Content-Type": "application/json",
        "x-bot-secret": secret,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as T & {
      error?: string;
    };

    if (!response.ok) {
      throw new Error(
        data.error ??
          `WhatsApp Bot gateway merespons status HTTP ${response.status}.`
      );
    }

    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getWaBotStatus(): Promise<WaBotStatusView> {
  try {
    const data = await callGateway<{
      status?: "open" | "connecting" | "close";
      qrDataUrl?: string | null;
      phone?: string | null;
      pushName?: string | null;
      historySync?: WaHistorySyncStatus | null;
    }>("/status", { method: "GET", timeoutMs: 2_500 });

    return {
      status: data.status ?? "close",
      qrDataUrl: data.qrDataUrl ?? null,
      phone: data.phone ?? null,
      pushName: data.pushName ?? null,
      historySync: data.historySync ?? null,
      error: null,
    };
  } catch (error) {
    return {
      status: "offline",
      qrDataUrl: null,
      phone: null,
      pushName: null,
      historySync: null,
      error:
        error instanceof Error
          ? error.message
          : "Service WhatsApp Bot belum aktif.",
    };
  }
}

export async function sendWaTextMessage(input: {
  target: string;
  text: string;
  quoted?: {
    externalId: string;
    fromMe: boolean;
    body: string;
  } | null;
}): Promise<{ externalId: string | null }> {
  const jid = phone08ToWaJid(input.target);
  const body: Record<string, unknown> = { jid, text: input.text };
  if (input.quoted?.externalId) {
    body.quoted = input.quoted;
  }
  const data = await callGateway<{ externalId?: string | null }>("/send-text", {
    method: "POST",
    body,
  });
  return { externalId: data.externalId ?? null };
}

export async function sendWaImageMessage(input: {
  target: string;
  imageDataUrl: string;
  caption?: string;
}): Promise<{ externalId: string | null }> {
  const jid = phone08ToWaJid(input.target);
  const data = await callGateway<{ externalId?: string | null }>(
    "/send-image",
    {
      method: "POST",
      body: {
        jid,
        imageDataUrl: input.imageDataUrl,
        caption: input.caption ?? "",
      },
    }
  );
  return { externalId: data.externalId ?? null };
}

export async function sendWaMediaMessage(input: {
  target: string;
  mediaType: "image" | "video" | "audio" | "document";
  buffer: Buffer;
  mimeType?: string | null;
  fileName?: string | null;
  caption?: string;
  ptt?: boolean;
  quoted?: {
    externalId: string;
    fromMe: boolean;
    body: string;
  } | null;
}): Promise<{ externalId: string | null }> {
  const jid = phone08ToWaJid(input.target);
  const body: Record<string, unknown> = {
    jid,
    mediaType: input.mediaType,
    base64: input.buffer.toString("base64"),
    mimeType: input.mimeType ?? null,
    fileName: input.fileName ?? null,
    caption: input.caption ?? "",
    ptt: Boolean(input.ptt),
  };
  if (input.quoted?.externalId) {
    body.quoted = input.quoted;
  }
  const data = await callGateway<{ externalId?: string | null }>(
    "/send-media",
    {
      method: "POST",
      body,
      timeoutMs: 45_000,
    }
  );
  return { externalId: data.externalId ?? null };
}

export async function fetchWaProfilePicture(
  target: string,
  force = false
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const jid = phone08ToWaJid(target);
  const query = new URLSearchParams({ jid });
  if (force) {
    query.set("force", "1");
  }
  const data = await callGateway<{
    base64?: string | null;
    mimeType?: string | null;
  }>(`/profile-picture?${query.toString()}`, {
    method: "GET",
    timeoutMs: 12_000,
  });
  if (!data.base64) {
    return null;
  }
  return {
    buffer: Buffer.from(data.base64, "base64"),
    mimeType: data.mimeType || "image/jpeg",
  };
}

export async function revokeWaMessage(input: {
  target: string;
  externalId: string;
  fromMe: boolean;
}): Promise<void> {
  const jid = phone08ToWaJid(input.target);
  await callGateway("/delete-message", {
    method: "POST",
    body: {
      jid,
      externalId: input.externalId,
      fromMe: input.fromMe,
    },
  });
}

export async function requestWaOlderHistory(input: {
  target: string;
  oldestExternalId: string;
  oldestFromMe: boolean;
  oldestTimestampMs: number;
  count?: number;
}): Promise<{ requestId: string | null }> {
  const jid = phone08ToWaJid(input.target);
  const data = await callGateway<{ requestId?: string | null }>(
    "/sync-chat-history",
    {
      method: "POST",
      body: {
        jid,
        oldestExternalId: input.oldestExternalId,
        oldestFromMe: input.oldestFromMe,
        oldestTimestampMs: input.oldestTimestampMs,
        count: input.count ?? 50,
      },
      timeoutMs: 20_000,
    }
  );
  return { requestId: data.requestId ?? null };
}

export async function triggerWaBotAction(
  action: "reconnect" | "logout"
): Promise<WaBotStatusView> {
  await callGateway(`/${action}`, { method: "POST" });
  return getWaBotStatus();
}
