const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {
  default: makeWASocket,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestWaWebVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
} = require("@whiskeysockets/baileys");
const express = require("express");
const pino = require("pino");
const QRCode = require("qrcode");
const qrcodeTerminal = require("qrcode-terminal");
require("dotenv").config();

const { transcodeToWhatsappOpus } = require("./lib/audio");
const { analyzeImageForensics } = require("./lib/forensics");
const {
  createSequentialQueue,
  sendHumanizedBubbles,
  sendHumanizedText,
} = require("./lib/humanizer");
const { extractTextFromImageBuffer } = require("./lib/ocr");
const { forwardToNextWebhook } = require("./lib/webhook");

const PORT = Number.parseInt(process.env.PORT || "3001", 10);
const WA_BOT_SECRET = (process.env.WA_BOT_SECRET || "").trim();
const NEXT_WEBHOOK_URL = (process.env.NEXT_WEBHOOK_URL || "").trim();
const INBOUND_DEBOUNCE_MS = Math.max(
  0,
  Number.parseInt(process.env.WA_REPLY_DEBOUNCE_MS || "10000", 10)
);
const CRON_INTERVAL_MS = Math.max(
  60_000,
  Number.parseInt(process.env.WA_CRON_INTERVAL_MS || "300000", 10)
);
const AUTH_DIR = path.join(__dirname, "auth_info");

if (!WA_BOT_SECRET) {
  throw new Error("WA_BOT_SECRET wajib diisi pada wa-bot/.env.");
}
if (!NEXT_WEBHOOK_URL) {
  throw new Error("NEXT_WEBHOOK_URL wajib diisi pada wa-bot/.env.");
}

const logger = pino({ level: "warn" });
const enqueueChat = createSequentialQueue();
const botSentMessageIds = new Set();
const processedInboundIds = new Set();
const sentMessageStore = new Map();
const avatarFetchCache = new Map();
const pendingInboundBatches = new Map();
const contactNameMap = new Map();
const lidToPhoneMap = new Map();
const groupSubjectCache = new Map();
const historySyncState = {
  status: "idle",
  progress: null,
  totalChatsSynced: 0,
  totalMessagesSynced: 0,
  lastSyncedAt: null,
  lastError: null,
};
let historySyncChain = Promise.resolve();

function extractTimestampMs(rawTs) {
  if (!rawTs) {
    return Date.now();
  }
  let num = 0;
  if (typeof rawTs === "number") {
    num = rawTs;
  } else if (typeof rawTs === "string") {
    num = Number(rawTs);
  } else if (typeof rawTs === "object") {
    if (typeof rawTs.toNumber === "function") {
      num = rawTs.toNumber();
    } else if (typeof rawTs.low === "number") {
      num = rawTs.low;
    }
  }
  if (!Number.isFinite(num) || num <= 0) {
    return Date.now();
  }
  return num < 10_000_000_000 ? num * 1000 : num;
}

function unwrapMessageContent(message) {
  if (!message || typeof message !== "object") {
    return null;
  }
  let current = message;
  for (let depth = 0; depth < 4; depth += 1) {
    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
    } else if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
    } else if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
    } else if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
    } else {
      break;
    }
  }
  return current;
}

function setBoundedMap(map, key, value, maxSize = 2000) {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    map.delete(oldest);
  }
}

function recordContactMeta(contact) {
  if (!contact || !contact.id) {
    return;
  }
  const name = (
    contact.name ||
    contact.notify ||
    contact.verifiedName ||
    ""
  ).trim();
  if (name) {
    setBoundedMap(contactNameMap, contact.id, name, 2000);
  }
  if (contact.lid && contact.id.endsWith("@s.whatsapp.net")) {
    setBoundedMap(lidToPhoneMap, contact.lid, contact.id, 2000);
    if (name && !contactNameMap.has(contact.lid)) {
      setBoundedMap(contactNameMap, contact.lid, name, 2000);
    }
  }
  if (contact.id.endsWith("@lid") && contact.phoneNumber) {
    setBoundedMap(lidToPhoneMap, contact.id, String(contact.phoneNumber), 2000);
  }
}

async function resolveGroupSubject(jid) {
  if (groupSubjectCache.has(jid)) {
    return groupSubjectCache.get(jid);
  }
  if (contactNameMap.has(jid)) {
    return contactNameMap.get(jid);
  }
  if (!sock || connectionStatus !== "open") {
    return null;
  }
  try {
    const meta = await sock.groupMetadata(jid);
    if (meta?.subject) {
      setBoundedMap(groupSubjectCache, jid, meta.subject, 500);
      setBoundedMap(contactNameMap, jid, meta.subject, 2000);
      return meta.subject;
    }
  } catch {
    return null;
  }
  return null;
}

async function postHistoryBatch(payload) {
  const syncUrl = new URL("/api/wa/history-sync", NEXT_WEBHOOK_URL).toString();
  const response = await fetch(syncUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-bot-secret": WA_BOT_SECRET,
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status}: ${errText.slice(0, 160)}`);
  }
  return response.json().catch(() => ({ ok: true }));
}

async function dispatchWebhookAndReply(waJid, payload, options) {
  const { fromMe, quoteMsg } = options;
  const response = await forwardToNextWebhook({
    webhookUrl: NEXT_WEBHOOK_URL,
    secret: WA_BOT_SECRET,
    payload,
  });

  if (
    response.shouldReply &&
    (response.replyText ||
      (Array.isArray(response.replyBubbles) &&
        response.replyBubbles.length > 0)) &&
    sock &&
    connectionStatus === "open"
  ) {
    const bubbles =
      Array.isArray(response.replyBubbles) &&
      response.replyBubbles.length > 0
        ? response.replyBubbles
        : [response.replyText];
    const quotedMsg = response.quoteIncoming ? quoteMsg : undefined;

    if (fromMe) {
      for (const bubble of bubbles) {
        const sentReply = await sock.sendMessage(waJid, {
          text: String(bubble),
        });
        recordBotSentId(sentReply);
      }
    } else if (Array.isArray(response.replyBubbles)) {
      await sendHumanizedBubbles(
        sock,
        waJid,
        bubbles,
        recordBotSentId,
        quotedMsg
      );
    } else {
      await sendHumanizedText(
        sock,
        waJid,
        response.replyText,
        recordBotSentId,
        quotedMsg
      );
    }

    if (Array.isArray(response.attachments)) {
      for (const att of response.attachments) {
        if (!att || !att.imageDataUrl) {
          continue;
        }
        const base64Part = String(att.imageDataUrl).includes(",")
          ? String(att.imageDataUrl).split(",")[1]
          : String(att.imageDataUrl);
        const sentAtt = await sock.sendMessage(waJid, {
          image: Buffer.from(base64Part, "base64"),
          caption: att.caption ? String(att.caption) : "",
        });
        recordBotSentId(sentAtt);
      }
    }
  }
}

function scheduleInboundBatchFlush(waJid) {
  const entry = pendingInboundBatches.get(waJid);
  if (!entry) {
    return;
  }
  if (entry.timer) {
    clearTimeout(entry.timer);
  }
  entry.timer = setTimeout(() => {
    entry.timer = null;
    void flushInboundBatch(waJid);
  }, INBOUND_DEBOUNCE_MS);
}

async function flushInboundBatch(waJid) {
  const entry = pendingInboundBatches.get(waJid);
  if (!entry) {
    return;
  }
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  pendingInboundBatches.delete(waJid);

  const validItems = entry.items.filter(
    (item) => item.body || item.mediaPayload
  );
  if (validItems.length === 0) {
    return;
  }

  const lastItem = validItems[validItems.length - 1];
  const imageItem = [...validItems]
    .reverse()
    .find((item) => item.mediaPayload && item.mediaPayload.type === "image");
  const primaryQuoteMsg = (imageItem || lastItem).msg;

  const combinedBody = validItems
    .map((item) => item.body)
    .filter(Boolean)
    .join("\n");

  const senderPn =
    validItems.map((item) => item.senderPn).find(Boolean) || null;

  const payload = {
    waJid,
    senderPn,
    body: combinedBody,
    pushName: lastItem.pushName,
    externalId: lastItem.externalId,
    quotedExternalId: lastItem.quotedExternalId,
    fromMe: false,
    media: (imageItem || lastItem).mediaPayload,
    ocrText: imageItem ? imageItem.ocrText : lastItem.ocrText,
    ocrConfidence: imageItem ? imageItem.ocrConfidence : lastItem.ocrConfidence,
    forensics: imageItem ? imageItem.forensics : lastItem.forensics,
    batch: validItems.map((item) => ({
      body: item.body,
      externalId: item.externalId,
      quotedExternalId: item.quotedExternalId,
      media: item.mediaPayload,
      ocrText: item.ocrText,
      ocrConfidence: item.ocrConfidence,
      forensics: item.forensics,
    })),
  };

  await enqueueChat(waJid, async () => {
    try {
      await dispatchWebhookAndReply(waJid, payload, {
        fromMe: false,
        quoteMsg: primaryQuoteMsg,
      });
    } catch (error) {
      console.error(
        "[RentalPlus WA Bot] Gagal memproses batch pesan:",
        error instanceof Error ? error.message : String(error)
      );
    }
  });
}

async function fetchProfilePictureBase64(jid) {
  if (!sock || connectionStatus !== "open") {
    return null;
  }
  const now = Date.now();
  const cached = avatarFetchCache.get(jid);
  if (cached && now - cached.at < 6 * 60 * 60 * 1000) {
    return cached.value;
  }
  try {
    const picUrl = await sock.profilePictureUrl(jid, "image");
    if (!picUrl) {
      setBoundedMap(avatarFetchCache, jid, { at: now, value: null }, 400);
      return null;
    }
    const resp = await fetch(picUrl);
    if (!resp.ok) {
      setBoundedMap(avatarFetchCache, jid, { at: now, value: null }, 400);
      return null;
    }
    const arrayBuf = await resp.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      setBoundedMap(avatarFetchCache, jid, { at: now, value: null }, 400);
      return null;
    }
    const result = {
      base64: buffer.toString("base64"),
      mimeType: resp.headers.get("content-type") || "image/jpeg",
    };
    setBoundedMap(avatarFetchCache, jid, { at: now, value: result }, 400);
    return result;
  } catch {
    setBoundedMap(avatarFetchCache, jid, { at: now, value: null }, 400);
    return null;
  }
}

function recordBotSentId(sent) {
  const id = sent?.key?.id;
  if (!id) {
    return;
  }
  botSentMessageIds.add(id);
  if (botSentMessageIds.size > 500) {
    const oldest = botSentMessageIds.values().next().value;
    if (oldest) {
      botSentMessageIds.delete(oldest);
    }
  }
  if (sent?.message) {
    sentMessageStore.set(id, sent.message);
    if (sentMessageStore.size > 1000) {
      const oldestKey = sentMessageStore.keys().next().value;
      if (oldestKey) {
        sentMessageStore.delete(oldestKey);
      }
    }
  }
}

let sock = null;
let connectionStatus = "connecting";
let qrDataUrl = null;
let botUser = null;
let reconnectTimer = null;
let cronRunning = false;

async function triggerScheduledCron() {
  if (cronRunning || !sock || connectionStatus !== "open") {
    return;
  }
  cronRunning = true;
  try {
    const cronUrl = new URL("/api/cron/reminders", NEXT_WEBHOOK_URL).toString();
    const res = await fetch(cronUrl, {
      method: "POST",
      headers: {
        "x-bot-secret": WA_BOT_SECRET,
      },
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (
        data &&
        (data.sent > 0 ||
          data.failed > 0 ||
          data.autoCancelled > 0 ||
          data.dailyRecapSent)
      ) {
        console.log(
          `[RentalPlus WA Cron] sent=${data.sent} failed=${data.failed} autoCancelled=${data.autoCancelled} dailyRecap=${Boolean(data.dailyRecapSent)}`
        );
      }
    }
  } catch (error) {
    console.error(
      "[RentalPlus WA Cron] Gagal memicu cron reminders:",
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    cronRunning = false;
  }
}

function isAuthorized(req) {
  const received = String(req.headers["x-bot-secret"] || "").trim();
  const a = Buffer.from(received);
  const b = Buffer.from(WA_BOT_SECRET);
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function extractMessageText(rawMessage) {
  const message = unwrapMessageContent(rawMessage);
  if (!message) {
    return "";
  }
  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    message.documentMessage?.caption ||
    message.buttonsResponseMessage?.selectedDisplayText ||
    message.listResponseMessage?.title ||
    ""
  ).trim();
}

function extractMediaDescriptor(rawMessage) {
  const message = unwrapMessageContent(rawMessage);
  if (!message) {
    return null;
  }
  if (message.imageMessage) {
    return {
      type: "image",
      mimeType: message.imageMessage.mimetype || "image/jpeg",
      fileName: null,
    };
  }
  if (message.videoMessage) {
    return {
      type: "video",
      mimeType: message.videoMessage.mimetype || "video/mp4",
      fileName: null,
    };
  }
  if (message.audioMessage) {
    return {
      type: "audio",
      mimeType: message.audioMessage.mimetype || "audio/ogg",
      fileName: null,
    };
  }
  const doc = message.documentMessage;
  if (doc) {
    return {
      type: "document",
      mimeType: doc.mimetype || "application/octet-stream",
      fileName: doc.fileName || "dokumen",
    };
  }
  return null;
}

function extractQuotedExternalId(rawMessage) {
  const message = unwrapMessageContent(rawMessage);
  if (!message) {
    return null;
  }
  return (
    message.extendedTextMessage?.contextInfo?.stanzaId ||
    message.imageMessage?.contextInfo?.stanzaId ||
    message.videoMessage?.contextInfo?.stanzaId ||
    message.audioMessage?.contextInfo?.stanzaId ||
    message.documentMessage?.contextInfo?.stanzaId ||
    null
  );
}

async function startSocket() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  connectionStatus = "connecting";
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestWaWebVersion();

  sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    logger,
    printQRInTerminal: false,
    browser: ["RentalPlus", "Chrome", "1.0.0"],
    syncFullHistory: true,
    markOnlineOnConnect: false,
    getMessage: async (key) => {
      if (!key?.id) {
        return undefined;
      }
      return sentMessageStore.get(key.id) || undefined;
    },
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("contacts.upsert", (contacts) => {
    for (const contact of contacts || []) {
      recordContactMeta(contact);
    }
  });

  sock.ev.on("contacts.update", (updates) => {
    for (const contact of updates || []) {
      recordContactMeta(contact);
    }
  });

  sock.ev.on("chats.phoneNumberShare", ({ lid, jid }) => {
    if (lid && jid) {
      lidToPhoneMap.set(lid, jid);
    }
  });

  sock.ev.on("chats.upsert", (chats) => {
    const batchChats = [];
    for (const chat of chats || []) {
      const waJid = chat?.id || "";
      if (
        !waJid ||
        waJid === "status@broadcast" ||
        waJid.endsWith("@newsletter")
      ) {
        continue;
      }
      if (chat.name) {
        contactNameMap.set(waJid, chat.name);
        if (waJid.endsWith("@g.us")) {
          groupSubjectCache.set(waJid, chat.name);
        }
      }
      const mappedPhone = lidToPhoneMap.get(waJid) || null;
      batchChats.push({
        waJid,
        phone: mappedPhone,
        displayName: chat.name || contactNameMap.get(waJid) || null,
        unreadCount:
          typeof chat.unreadCount === "number" && chat.unreadCount > 0
            ? chat.unreadCount
            : 0,
        lastMessageAtMs: chat.conversationTimestamp
          ? extractTimestampMs(chat.conversationTimestamp)
          : null,
      });
    }
    if (batchChats.length > 0) {
      historySyncChain = historySyncChain
        .then(() =>
          postHistoryBatch({ chats: batchChats, messages: [], isLatest: false })
        )
        .catch(() => {});
    }
  });

  sock.ev.on(
    "messaging-history.set",
    ({ chats, contacts, messages, isLatest, progress }) => {
      for (const contact of contacts || []) {
        recordContactMeta(contact);
      }

      const normalizedChats = [];
      for (const chat of chats || []) {
        const waJid = chat?.id || "";
        if (
          !waJid ||
          waJid === "status@broadcast" ||
          waJid.endsWith("@newsletter")
        ) {
          continue;
        }
        if (chat.name) {
          contactNameMap.set(waJid, chat.name);
          if (waJid.endsWith("@g.us")) {
            groupSubjectCache.set(waJid, chat.name);
          }
        }
        normalizedChats.push({
          waJid,
          phone: lidToPhoneMap.get(waJid) || null,
          displayName: chat.name || contactNameMap.get(waJid) || null,
          unreadCount:
            typeof chat.unreadCount === "number" && chat.unreadCount > 0
              ? chat.unreadCount
              : 0,
          lastMessageAtMs: chat.conversationTimestamp
            ? extractTimestampMs(chat.conversationTimestamp)
            : null,
        });
      }

      const normalizedMessages = [];
      for (const msg of messages || []) {
        const waJid = msg?.key?.remoteJid || "";
        if (
          !waJid ||
          waJid === "status@broadcast" ||
          waJid.endsWith("@newsletter")
        ) {
          continue;
        }
        const rawBody = extractMessageText(msg.message);
        const mediaDesc = extractMediaDescriptor(msg.message);
        if (!rawBody && !mediaDesc) {
          continue;
        }
        const fromMe = Boolean(msg.key?.fromMe);
        const isGroup = waJid.endsWith("@g.us");
        const senderLabel =
          !fromMe && isGroup
            ? (
                msg.pushName ||
                contactNameMap.get(msg.key?.participant || "") ||
                ""
              ).trim()
            : "";
        const finalBody =
          senderLabel && rawBody
            ? `[${senderLabel}]: ${rawBody}`
            : senderLabel && !rawBody
              ? `[${senderLabel}]`
              : rawBody;
        const senderPn =
          msg.key?.senderPn ||
          msg.key?.participantPn ||
          lidToPhoneMap.get(waJid) ||
          null;

        normalizedMessages.push({
          waJid,
          senderPn,
          externalId: msg.key?.id || null,
          fromMe,
          timestampMs: extractTimestampMs(msg.messageTimestamp),
          messageType: mediaDesc ? mediaDesc.type : "text",
          body: finalBody,
          quotedExternalId: extractQuotedExternalId(msg.message),
          mediaMimeType: mediaDesc ? mediaDesc.mimeType : null,
          mediaFileName: mediaDesc ? mediaDesc.fileName : null,
          pushName: isGroup
            ? contactNameMap.get(waJid) || null
            : msg.pushName || contactNameMap.get(waJid) || null,
        });
      }

      historySyncState.status = "syncing";
      historySyncState.progress =
        typeof progress === "number" ? progress : historySyncState.progress;
      historySyncState.lastError = null;

      historySyncChain = historySyncChain
        .then(async () => {
          const chunkSize = 150;
          const totalChunks = Math.max(
            1,
            Math.ceil(normalizedMessages.length / chunkSize)
          );
          for (let i = 0; i < totalChunks; i += 1) {
            const msgChunk = normalizedMessages.slice(
              i * chunkSize,
              (i + 1) * chunkSize
            );
            const chatChunk = i === 0 ? normalizedChats : [];
            const isFinalChunk = Boolean(isLatest) && i === totalChunks - 1;
            const res = await postHistoryBatch({
              chats: chatChunk,
              messages: msgChunk,
              isLatest: isFinalChunk,
              totalChatsSynced:
                historySyncState.totalChatsSynced + chatChunk.length,
              totalMessagesSynced:
                historySyncState.totalMessagesSynced + msgChunk.length,
            });
            historySyncState.totalChatsSynced += Number(
              res?.upsertedChats ?? chatChunk.length
            );
            historySyncState.totalMessagesSynced += Number(
              res?.insertedMessages ?? msgChunk.length
            );
          }
          if (isLatest) {
            historySyncState.status = "completed";
            historySyncState.progress = 100;
            historySyncState.lastSyncedAt = new Date().toISOString();
          }
        })
        .catch((error) => {
          historySyncState.lastError =
            error instanceof Error ? error.message : String(error);
          console.error(
            "[RentalPlus WA Bot] Gagal sync history:",
            historySyncState.lastError
          );
        });
    }
  );

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      connectionStatus = "connecting";
      qrcodeTerminal.generate(qr, { small: true });
      qrDataUrl = await QRCode.toDataURL(qr, { width: 300, margin: 2 });
    }

    if (connection === "open") {
      connectionStatus = "open";
      qrDataUrl = null;
      botUser = sock.user || null;
      console.log("[RentalPlus WA Bot] Terhubung:", botUser?.id || "unknown");
    }

    if (connection === "close") {
      connectionStatus = "close";
      botUser = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;

      if (loggedOut) {
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        qrDataUrl = null;
      }

      reconnectTimer = setTimeout(() => {
        void startSocket();
      }, 3000);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") {
      return;
    }

    for (const msg of messages) {
      const waJid = msg.key?.remoteJid || "";
      if (
        !waJid ||
        waJid === "status@broadcast" ||
        waJid.endsWith("@newsletter")
      ) {
        continue;
      }

      const body = extractMessageText(msg.message);
      const mediaDesc = extractMediaDescriptor(msg.message);
      if (!body && !mediaDesc) {
        continue;
      }

      const fromMe = Boolean(msg.key?.fromMe);
      const externalId = msg.key?.id || null;
      if (fromMe && externalId && botSentMessageIds.has(externalId)) {
        continue;
      }
      if (!fromMe && externalId) {
        if (processedInboundIds.has(externalId)) {
          continue;
        }
        processedInboundIds.add(externalId);
        if (processedInboundIds.size > 1000) {
          const oldestInbound = processedInboundIds.values().next().value;
          if (oldestInbound) {
            processedInboundIds.delete(oldestInbound);
          }
        }
      }

      if (waJid.endsWith("@g.us")) {
        if (body.trim().toLowerCase() === "!getid") {
          try {
            const sentId = await sock.sendMessage(waJid, {
              text: `ID Grup WhatsApp ini:\n\n${waJid}\n\nSalin dan tempel ke menu Pengaturan > Pengingat > ID Grup Notifikasi WhatsApp.`,
            });
            recordBotSentId(sentId);
          } catch (error) {
            console.error(
              "[RentalPlus WA Bot] Gagal balas !getid:",
              error instanceof Error ? error.message : String(error)
            );
          }
        }
        const groupSubject = await resolveGroupSubject(waJid);
        const senderLabel = !fromMe
          ? (
              msg.pushName ||
              contactNameMap.get(msg.key?.participant || "") ||
              ""
            ).trim()
          : "";
        const groupBody =
          senderLabel && body
            ? `[${senderLabel}]: ${body}`
            : senderLabel && !body
              ? `[${senderLabel}]`
              : body;
        void enqueueChat(waJid, async () => {
          try {
            let mediaPayload = null;
            if (mediaDesc && sock) {
              try {
                const downloaded = await downloadMediaMessage(
                  msg,
                  "buffer",
                  {},
                  {
                    logger,
                    reuploadRequest: sock.updateMediaMessage,
                  }
                );
                if (
                  Buffer.isBuffer(downloaded) &&
                  downloaded.length > 0 &&
                  downloaded.length <= 25 * 1024 * 1024
                ) {
                  mediaPayload = {
                    type: mediaDesc.type,
                    mimeType: mediaDesc.mimeType,
                    fileName: mediaDesc.fileName,
                    base64: downloaded.toString("base64"),
                  };
                }
              } catch {}
            }
            if (!groupBody && !mediaPayload) {
              return;
            }
            await dispatchWebhookAndReply(
              waJid,
              {
                waJid,
                senderPn: null,
                body: groupBody,
                pushName: groupSubject || null,
                externalId,
                quotedExternalId: extractQuotedExternalId(msg.message),
                fromMe,
                media: mediaPayload,
              },
              { fromMe, quoteMsg: msg }
            );
          } catch (error) {
            console.error(
              "[RentalPlus WA Bot] Gagal memproses pesan grup:",
              error instanceof Error ? error.message : String(error)
            );
          }
        });
        continue;
      }

      const pushName = msg.pushName || null;
      const senderPn = msg.key?.senderPn || msg.key?.participantPn || null;
      const quotedExternalId = extractQuotedExternalId(msg.message);

      if (fromMe) {
        const pending = pendingInboundBatches.get(waJid);
        if (pending && pending.timer) {
          clearTimeout(pending.timer);
          pending.timer = null;
          void flushInboundBatch(waJid);
        }

        void enqueueChat(waJid, async () => {
          try {
            let mediaPayload = null;
            if (mediaDesc && sock) {
              try {
                const downloaded = await downloadMediaMessage(
                  msg,
                  "buffer",
                  {},
                  {
                    logger,
                    reuploadRequest: sock.updateMediaMessage,
                  }
                );
                if (
                  Buffer.isBuffer(downloaded) &&
                  downloaded.length > 0 &&
                  downloaded.length <= 25 * 1024 * 1024
                ) {
                  mediaPayload = {
                    type: mediaDesc.type,
                    mimeType: mediaDesc.mimeType,
                    fileName: mediaDesc.fileName,
                    base64: downloaded.toString("base64"),
                  };
                }
              } catch (mediaErr) {
                console.error(
                  "[RentalPlus WA Bot] Gagal mengunduh media keluar:",
                  mediaErr instanceof Error
                    ? mediaErr.message
                    : String(mediaErr)
                );
              }
            }

            if (!body && !mediaPayload) {
              return;
            }

            await dispatchWebhookAndReply(
              waJid,
              {
                waJid,
                senderPn,
                body,
                pushName,
                externalId,
                quotedExternalId,
                fromMe: true,
                media: mediaPayload,
              },
              { fromMe: true, quoteMsg: msg }
            );
          } catch (error) {
            console.error(
              "[RentalPlus WA Bot] Gagal memproses pesan admin:",
              error instanceof Error ? error.message : String(error)
            );
          }
        });
        continue;
      }

      let entry = pendingInboundBatches.get(waJid);
      if (!entry) {
        entry = { items: [], inflight: 0, timer: null };
        pendingInboundBatches.set(waJid, entry);
      }
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entry.inflight += 1;

      const slot = {
        msg,
        senderPn,
        body,
        pushName,
        externalId,
        quotedExternalId,
        mediaPayload: null,
        ocrText: null,
        ocrConfidence: 0,
        forensics: null,
      };
      entry.items.push(slot);

      void (async () => {
        try {
          if (mediaDesc && sock) {
            try {
              const downloaded = await downloadMediaMessage(
                msg,
                "buffer",
                {},
                {
                  logger,
                  reuploadRequest: sock.updateMediaMessage,
                }
              );
              if (
                Buffer.isBuffer(downloaded) &&
                downloaded.length > 0 &&
                downloaded.length <= 25 * 1024 * 1024
              ) {
                slot.mediaPayload = {
                  type: mediaDesc.type,
                  mimeType: mediaDesc.mimeType,
                  fileName: mediaDesc.fileName,
                  base64: downloaded.toString("base64"),
                };
                if (
                  mediaDesc.type === "image" &&
                  downloaded.length <= 10 * 1024 * 1024
                ) {
                  let ocrWords = [];
                  try {
                    const ocr = await extractTextFromImageBuffer(downloaded);
                    slot.ocrText = ocr.text;
                    slot.ocrConfidence = ocr.confidence;
                    ocrWords = ocr.words || [];
                  } catch (ocrErr) {
                    console.error(
                      "[RentalPlus WA Bot] Gagal OCR gambar masuk:",
                      ocrErr instanceof Error ? ocrErr.message : String(ocrErr)
                    );
                  }
                  try {
                    slot.forensics = await analyzeImageForensics(
                      downloaded,
                      ocrWords
                    );
                  } catch (forensicErr) {
                    console.error(
                      "[RentalPlus WA Bot] Gagal forensik gambar:",
                      forensicErr instanceof Error
                        ? forensicErr.message
                        : String(forensicErr)
                    );
                  }
                }
              }
            } catch (mediaErr) {
              console.error(
                "[RentalPlus WA Bot] Gagal mengunduh media masuk:",
                mediaErr instanceof Error ? mediaErr.message : String(mediaErr)
              );
            }
          }
        } finally {
          entry.inflight = Math.max(0, entry.inflight - 1);
          if (entry.inflight === 0) {
            scheduleInboundBatchFlush(waJid);
          }
        }
      })();
    }
  });
}

const app = express();
app.use(express.json({ limit: "35mb" }));

app.use((req, res, next) => {
  if (!isAuthorized(req)) {
    res.status(401).json({ error: "Bot secret tidak valid." });
    return;
  }
  next();
});

app.get("/status", (_req, res) => {
  const rawId = botUser?.id ? String(botUser.id).split(":")[0].split("@")[0] : null;
  res.json({
    status: connectionStatus,
    qrDataUrl,
    phone: rawId,
    pushName: botUser?.name || null,
    historySync: historySyncState,
  });
});

app.post("/sync-chat-history", async (req, res) => {
  try {
    if (!sock || connectionStatus !== "open") {
      res.status(503).json({ error: "WhatsApp Bot belum terhubung." });
      return;
    }
    const { jid, oldestExternalId, oldestFromMe, oldestTimestampMs, count } =
      req.body || {};
    if (!jid || !oldestExternalId || !oldestTimestampMs) {
      res.status(400).json({
        error:
          "Parameter jid, oldestExternalId, dan oldestTimestampMs wajib diisi.",
      });
      return;
    }
    const safeCount = Math.min(100, Math.max(10, Number(count || 50)));
    const requestId = await sock.fetchMessageHistory(
      safeCount,
      {
        remoteJid: String(jid),
        fromMe: Boolean(oldestFromMe),
        id: String(oldestExternalId),
      },
      Number(oldestTimestampMs)
    );
    res.json({ ok: true, requestId: requestId || null });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Gagal menarik riwayat pesan lebih lama.",
    });
  }
});

app.get("/profile-picture", async (req, res) => {
  try {
    const jid = String(req.query.jid || "").trim();
    if (!jid) {
      res.status(400).json({ error: "Parameter jid wajib diisi." });
      return;
    }
    if (req.query.force === "1") {
      avatarFetchCache.delete(jid);
    }
    const result = await fetchProfilePictureBase64(jid);
    res.json({
      ok: true,
      base64: result?.base64 || null,
      mimeType: result?.mimeType || null,
    });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Gagal mengambil foto profil.",
    });
  }
});

app.post("/send-text", async (req, res) => {
  try {
    if (!sock || connectionStatus !== "open") {
      res.status(503).json({ error: "WhatsApp Bot belum terhubung." });
      return;
    }
    const { jid, text, quoted } = req.body || {};
    if (!jid || !text) {
      res.status(400).json({ error: "Parameter jid dan text wajib diisi." });
      return;
    }

    const sendOptions =
      quoted && quoted.externalId
        ? {
            quoted: {
              key: {
                remoteJid: String(jid),
                fromMe: Boolean(quoted.fromMe),
                id: String(quoted.externalId),
              },
              message: {
                conversation: String(quoted.body || ""),
              },
            },
          }
        : undefined;

    const sent = await sock.sendMessage(
      String(jid),
      { text: String(text) },
      sendOptions
    );
    recordBotSentId(sent);
    res.json({ ok: true, externalId: sent?.key?.id || null });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Gagal mengirim teks WA.",
    });
  }
});

app.post("/delete-message", async (req, res) => {
  try {
    if (!sock || connectionStatus !== "open") {
      res.status(503).json({ error: "WhatsApp Bot belum terhubung." });
      return;
    }
    const { jid, externalId, fromMe } = req.body || {};
    if (!jid || !externalId) {
      res
        .status(400)
        .json({ error: "Parameter jid dan externalId wajib diisi." });
      return;
    }

    await sock.sendMessage(String(jid), {
      delete: {
        remoteJid: String(jid),
        fromMe: Boolean(fromMe),
        id: String(externalId),
      },
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Gagal menghapus pesan di WhatsApp.",
    });
  }
});

app.post("/send-image", async (req, res) => {
  try {
    if (!sock || connectionStatus !== "open") {
      res.status(503).json({ error: "WhatsApp Bot belum terhubung." });
      return;
    }
    const { jid, imageDataUrl, caption } = req.body || {};
    if (!jid || !imageDataUrl) {
      res
        .status(400)
        .json({ error: "Parameter jid dan imageDataUrl wajib diisi." });
      return;
    }

    const base64Part = String(imageDataUrl).includes(",")
      ? String(imageDataUrl).split(",")[1]
      : String(imageDataUrl);
    const buffer = Buffer.from(base64Part, "base64");
    const sent = await sock.sendMessage(String(jid), {
      image: buffer,
      caption: caption ? String(caption) : "",
    });
    recordBotSentId(sent);
    res.json({ ok: true, externalId: sent?.key?.id || null });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Gagal mengirim gambar WA.",
    });
  }
});

app.post("/send-media", async (req, res) => {
  try {
    if (!sock || connectionStatus !== "open") {
      res.status(503).json({ error: "WhatsApp Bot belum terhubung." });
      return;
    }
    const { jid, mediaType, base64, mimeType, fileName, caption, ptt, quoted } =
      req.body || {};
    if (!jid || !mediaType || !base64) {
      res.status(400).json({
        error: "Parameter jid, mediaType, dan base64 wajib diisi.",
      });
      return;
    }

    const buffer = Buffer.from(String(base64), "base64");
    const cleanCaption = caption ? String(caption) : "";
    const cleanMime = mimeType ? String(mimeType) : undefined;
    const sendOptions =
      quoted && quoted.externalId
        ? {
            quoted: {
              key: {
                remoteJid: String(jid),
                fromMe: Boolean(quoted.fromMe),
                id: String(quoted.externalId),
              },
              message: {
                conversation: String(quoted.body || ""),
              },
            },
          }
        : undefined;

    let content;
    if (mediaType === "image") {
      content = {
        image: buffer,
        caption: cleanCaption,
        mimetype: cleanMime,
      };
    } else if (mediaType === "video") {
      content = {
        video: buffer,
        caption: cleanCaption,
        mimetype: cleanMime,
      };
    } else if (mediaType === "audio") {
      const opusBuffer = await transcodeToWhatsappOpus(buffer);
      content = {
        audio: opusBuffer,
        mimetype: "audio/ogg; codecs=opus",
        ptt: Boolean(ptt),
      };
    } else {
      content = {
        document: buffer,
        mimetype: cleanMime || "application/octet-stream",
        fileName: fileName ? String(fileName) : "dokumen",
        caption: cleanCaption,
      };
    }

    const sent = await sock.sendMessage(String(jid), content, sendOptions);
    recordBotSentId(sent);
    res.json({ ok: true, externalId: sent?.key?.id || null });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Gagal mengirim media WA.",
    });
  }
});

app.post("/reconnect", async (_req, res) => {
  try {
    if (sock) {
      sock.end(undefined);
    }
    await startSocket();
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Gagal reconnect bot.",
    });
  }
});

app.post("/logout", async (_req, res) => {
  try {
    if (sock) {
      await sock.logout().catch(() => {});
    }
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    qrDataUrl = null;
    connectionStatus = "close";
    historySyncState.status = "idle";
    historySyncState.progress = null;
    historySyncState.totalChatsSynced = 0;
    historySyncState.totalMessagesSynced = 0;
    historySyncState.lastSyncedAt = null;
    historySyncState.lastError = null;
    await startSocket();
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : "Gagal logout bot.",
    });
  }
});

function scheduleReconnect(delayMs = 3000) {
  if (reconnectTimer) {
    return;
  }
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void startSocket().catch((error) => {
      connectionStatus = "close";
      console.error(
        "[RentalPlus WA Bot] Gagal reconnect WhatsApp:",
        error instanceof Error ? error.message : String(error)
      );
      scheduleReconnect(5000);
    });
  }, delayMs);
}

process.on("unhandledRejection", (reason) => {
  console.error(
    "[RentalPlus WA Bot] Unhandled rejection:",
    reason instanceof Error ? reason.message : String(reason)
  );
  if (connectionStatus === "close") {
    scheduleReconnect(3000);
  }
});

process.on("uncaughtException", (error) => {
  console.error(
    "[RentalPlus WA Bot] Uncaught exception:",
    error instanceof Error ? error.message : String(error)
  );
  if (connectionStatus === "close") {
    scheduleReconnect(3000);
  }
});

app.listen(PORT, () => {
  console.log(`[RentalPlus WA Bot] HTTP gateway aktif di port ${PORT}`);
  void startSocket().catch((error) => {
    connectionStatus = "close";
    console.error(
      "[RentalPlus WA Bot] Gagal memulai koneksi WhatsApp:",
      error instanceof Error ? error.message : String(error)
    );
    scheduleReconnect(5000);
  });
  setTimeout(() => {
    void triggerScheduledCron();
  }, 30_000);
  setInterval(() => {
    void triggerScheduledCron();
  }, CRON_INTERVAL_MS);
});
