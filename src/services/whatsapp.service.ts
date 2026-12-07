import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  customers,
  orders,
  paymentMethods,
  waConversationLabels,
  waConversations,
  waLabels,
  waMessages,
  waQuickReplies,
} from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import {
  inferMessageMediaType,
  saveChatMediaBuffer,
  saveDataUrlAsChatMedia,
} from "@/lib/media-storage";
import type { PaymentProofForensicsInput } from "@/lib/payment-fraud-scorer";
import { isWaGroupJid } from "@/lib/route-slugs";
import { getRequiredSetting } from "@/lib/settings";
import {
  computeTakeoverDeadline,
  isHumanTakeoverExpired,
  parseTakeoverTimeoutMinutes,
} from "@/lib/takeover";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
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
  type ParsedValidateCommand,
} from "@/lib/whatsapp-format";
import { recordActivity } from "./activity.service";
import { generateRentalAiReply, getGeminiConfig } from "./gemini.service";
import { getOrderInvoiceData } from "./invoice.service";
import { validatePaymentProcess } from "./order-process.service";
import { processIncomingPaymentProofOcr } from "./payment-proof.service";
import { notifyOrderLifecycleEvent } from "./wa-notification.service";
import {
  fetchWaProfilePicture,
  requestWaOlderHistory,
  revokeWaMessage,
  sendWaImageMessage,
  sendWaMediaMessage,
  sendWaTextMessage,
} from "./wa-gateway.service";

export interface WaLabelView {
  id: number;
  name: string;
  slug: string;
  colorTone: string;
}

export interface WaMessageReplyView {
  id: number;
  senderType: "customer" | "ai" | "admin" | "system";
  body: string;
}

export interface WaConversationSummaryView {
  id: number;
  waJid: string;
  isGroup: boolean;
  phone: string;
  displayName: string | null;
  avatarUrl: string | null;
  customerId: number | null;
  customerName: string | null;
  mode: "ai_auto" | "human_takeover";
  humanTakeoverUntil: string | null;
  isPinned: boolean;
  isMarkedUnread: boolean;
  adminNotes: string | null;
  labels: WaLabelView[];
  lastMessageAt: string;
  unreadCount: number;
  lastMessagePreview: string | null;
}

export interface WaMessageView {
  id: number;
  conversationId: number;
  externalId: string | null;
  replyToMessageId: number | null;
  replyTo: WaMessageReplyView | null;
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "admin" | "system";
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  mediaUrl: string | null;
  mediaMimeType: string | null;
  mediaFileName: string | null;
  isStarred: boolean;
  deliveryStatus: "queued" | "sent" | "delivered" | "failed";
  errorMessage: string | null;
  createdAt: string;
}

function formatMessagePreview(
  msg:
    | {
        body: string;
        messageType: "text" | "image" | "video" | "audio" | "document";
        mediaFileName: string | null;
      }
    | undefined
): string | null {
  if (!msg) {
    return null;
  }
  const cleanBody = msg.body.trim();
  if (cleanBody) {
    return cleanBody;
  }
  if (msg.messageType === "image") {
    return "Foto";
  }
  if (msg.messageType === "video") {
    return "Video";
  }
  if (msg.messageType === "audio") {
    return "Voice Note";
  }
  if (msg.messageType === "document") {
    return msg.mediaFileName ? `File: ${msg.mediaFileName}` : "Dokumen";
  }
  return null;
}

export interface WaConversationDetailView {
  conversation: WaConversationSummaryView;
  messages: WaMessageView[];
  customerProfile: {
    id: number;
    fullNameKtp: string;
    phone: string;
    email: string;
    address: string;
    status: string;
  } | null;
  customerOrders: Array<{
    id: number;
    bookingCode: string;
    statusLabel: string;
    totalAmount: number;
    paidAmount: number;
  }>;
}

const ALLOWED_LABEL_TONES = new Set([
  "zinc",
  "blue",
  "emerald",
  "amber",
  "rose",
  "violet",
]);

function slugifyLabelName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export async function listWaLabels(): Promise<WaLabelView[]> {
  const rows = await db
    .select()
    .from(waLabels)
    .orderBy(asc(waLabels.name), asc(waLabels.id));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    colorTone: row.colorTone,
  }));
}

export async function createWaLabel(input: {
  name: string;
  colorTone?: string;
}): Promise<WaLabelView> {
  const name = assertNonEmpty(input.name, "Nama label/grup").slice(0, 64);
  const slug = slugifyLabelName(name);
  if (!slug) {
    throw new Error("Nama label/grup harus mengandung huruf atau angka.");
  }

  const rawTone = (input.colorTone ?? "zinc").trim().toLowerCase();
  if (!ALLOWED_LABEL_TONES.has(rawTone)) {
    throw new Error("Pilihan warna label tidak valid.");
  }

  const [existing] = await db
    .select({ id: waLabels.id })
    .from(waLabels)
    .where(eq(waLabels.slug, slug))
    .limit(1);

  if (existing) {
    throw new Error(`Label "${name}" sudah ada.`);
  }

  const now = new Date();
  const [inserted] = await db
    .insert(waLabels)
    .values({
      name,
      slug,
      colorTone: rawTone,
      createdAt: now,
    })
    .$returningId();

  return {
    id: inserted.id,
    name,
    slug,
    colorTone: rawTone,
  };
}

export async function deleteWaLabel(labelId: number): Promise<void> {
  const id = assertPositiveInt(labelId, "ID label");
  const [existing] = await db
    .select({ id: waLabels.id })
    .from(waLabels)
    .where(eq(waLabels.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Label tidak ditemukan.");
  }

  await db.delete(waLabels).where(eq(waLabels.id, id));
}

async function getTakeoverDeadlineFromSettings(
  now: Date
): Promise<Date | null> {
  const raw = await getRequiredSetting("ai_human_takeover_minutes");
  const minutes = parseTakeoverTimeoutMinutes(raw);
  return computeTakeoverDeadline(now, minutes);
}

export async function expireStaleHumanTakeovers(
  now = new Date()
): Promise<void> {
  await db
    .update(waConversations)
    .set({
      mode: "ai_auto",
      humanTakeoverUntil: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(waConversations.mode, "human_takeover"),
        isNotNull(waConversations.humanTakeoverUntil),
        lte(waConversations.humanTakeoverUntil, now)
      )
    );
}

export async function listWaConversations(): Promise<
  WaConversationSummaryView[]
> {
  await expireStaleHumanTakeovers();
  const rows = await db.query.waConversations.findMany({
    with: {
      customer: true,
      labels: {
        with: { label: true },
      },
      messages: {
        orderBy: [desc(waMessages.createdAt), desc(waMessages.id)],
        limit: 1,
      },
    },
    orderBy: [
      desc(waConversations.isPinned),
      desc(waConversations.lastMessageAt),
      desc(waConversations.id),
    ],
  });

  return rows.map((row) => ({
    id: row.id,
    waJid: row.waJid,
    isGroup: isWaGroupJid(row.waJid),
    phone: row.phone,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl ?? null,
    customerId: row.customerId,
    customerName: row.customer?.fullNameKtp ?? null,
    mode: row.mode,
    humanTakeoverUntil: row.humanTakeoverUntil
      ? row.humanTakeoverUntil.toISOString()
      : null,
    isPinned: row.isPinned,
    isMarkedUnread: row.isMarkedUnread,
    adminNotes: row.adminNotes ?? null,
    labels: row.labels.map((item) => ({
      id: item.label.id,
      name: item.label.name,
      slug: item.label.slug,
      colorTone: item.label.colorTone,
    })),
    lastMessageAt: row.lastMessageAt.toISOString(),
    unreadCount: row.unreadCount,
    lastMessagePreview: formatMessagePreview(row.messages[0]),
  }));
}

export async function getWaConversationDetail(
  conversationId: number,
  markAsRead = true
): Promise<WaConversationDetailView> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  await expireStaleHumanTakeovers();

  const row = await db.query.waConversations.findFirst({
    where: eq(waConversations.id, id),
    with: {
      customer: true,
      labels: {
        with: { label: true },
      },
      messages: {
        orderBy: [asc(waMessages.createdAt), asc(waMessages.id)],
      },
    },
  });

  if (!row) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  if (markAsRead && (row.unreadCount > 0 || row.isMarkedUnread)) {
    await db
      .update(waConversations)
      .set({ unreadCount: 0, isMarkedUnread: false, updatedAt: new Date() })
      .where(eq(waConversations.id, id));
  }

  const customerOrders = row.customerId
    ? await db.query.orders.findMany({
        where: eq(orders.customerId, row.customerId),
        with: { status: true },
        orderBy: [desc(orders.id)],
        limit: 10,
      })
    : [];

  const messageMap = new Map(row.messages.map((msg) => [msg.id, msg]));

  return {
    conversation: {
      id: row.id,
      waJid: row.waJid,
      isGroup: isWaGroupJid(row.waJid),
      phone: row.phone,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl ?? null,
      customerId: row.customerId,
      customerName: row.customer?.fullNameKtp ?? null,
      mode: row.mode,
      humanTakeoverUntil: row.humanTakeoverUntil
        ? row.humanTakeoverUntil.toISOString()
        : null,
      isPinned: row.isPinned,
      isMarkedUnread: markAsRead ? false : row.isMarkedUnread,
      adminNotes: row.adminNotes ?? null,
      labels: row.labels.map((item) => ({
        id: item.label.id,
        name: item.label.name,
        slug: item.label.slug,
        colorTone: item.label.colorTone,
      })),
      lastMessageAt: row.lastMessageAt.toISOString(),
      unreadCount: markAsRead ? 0 : row.unreadCount,
      lastMessagePreview: formatMessagePreview(
        row.messages[row.messages.length - 1]
      ),
    },
    messages: row.messages.map((msg) => {
      const parent = msg.replyToMessageId
        ? messageMap.get(msg.replyToMessageId)
        : undefined;
      return {
        id: msg.id,
        conversationId: msg.conversationId,
        externalId: msg.externalId ?? null,
        replyToMessageId: msg.replyToMessageId ?? null,
        replyTo: parent
          ? {
              id: parent.id,
              senderType: parent.senderType,
              body: formatMessagePreview(parent) ?? "",
            }
          : null,
        direction: msg.direction,
        senderType: msg.senderType,
        messageType: msg.messageType,
        body: msg.body,
        mediaUrl: msg.mediaUrl,
        mediaMimeType: msg.mediaMimeType ?? null,
        mediaFileName: msg.mediaFileName ?? null,
        isStarred: msg.isStarred,
        deliveryStatus: msg.deliveryStatus,
        errorMessage: msg.errorMessage,
        createdAt: msg.createdAt.toISOString(),
      };
    }),
    customerProfile: row.customer
      ? {
          id: row.customer.id,
          fullNameKtp: row.customer.fullNameKtp,
          phone: row.customer.phone,
          email: row.customer.email,
          address: row.customer.address,
          status: row.customer.status,
        }
      : null,
    customerOrders: customerOrders.map((order) => ({
      id: order.id,
      bookingCode: order.bookingCode,
      statusLabel: order.status.label,
      totalAmount: order.totalAmount,
      paidAmount: order.paidAmount,
    })),
  };
}

export async function setConversationMode(
  conversationId: number,
  mode: "ai_auto" | "human_takeover"
): Promise<void> {
  await updateConversationMeta({ conversationId, mode });
}

export async function updateConversationMeta(input: {
  conversationId: number;
  mode?: "ai_auto" | "human_takeover";
  isPinned?: boolean;
  isMarkedUnread?: boolean;
  adminNotes?: string | null;
  labelIds?: number[];
}): Promise<void> {
  const id = assertPositiveInt(input.conversationId, "ID percakapan");
  const [existing] = await db
    .select({ id: waConversations.id })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  const now = new Date();
  const patch: Partial<typeof waConversations.$inferInsert> = {
    updatedAt: now,
  };

  if (input.mode !== undefined) {
    patch.mode = input.mode;
    patch.humanTakeoverUntil =
      input.mode === "human_takeover"
        ? await getTakeoverDeadlineFromSettings(now)
        : null;
  }
  if (input.isPinned !== undefined) {
    patch.isPinned = input.isPinned;
  }
  if (input.isMarkedUnread !== undefined) {
    patch.isMarkedUnread = input.isMarkedUnread;
    if (!input.isMarkedUnread) {
      patch.unreadCount = 0;
    }
  }
  if (input.adminNotes !== undefined) {
    const trimmed = input.adminNotes?.trim() ?? "";
    patch.adminNotes = trimmed.length > 0 ? trimmed : null;
  }

  await db
    .update(waConversations)
    .set(patch)
    .where(eq(waConversations.id, id));

  if (input.labelIds !== undefined) {
    const uniqueIds = Array.from(
      new Set(
        input.labelIds.map((lblId) => assertPositiveInt(lblId, "ID label"))
      )
    );

    if (uniqueIds.length > 0) {
      const validRows = await db
        .select({ id: waLabels.id })
        .from(waLabels)
        .where(inArray(waLabels.id, uniqueIds));

      if (validRows.length !== uniqueIds.length) {
        throw new Error("Salah satu label yang dipilih tidak ditemukan.");
      }
    }

    await db
      .delete(waConversationLabels)
      .where(eq(waConversationLabels.conversationId, id));

    if (uniqueIds.length > 0) {
      await db.insert(waConversationLabels).values(
        uniqueIds.map((labelId) => ({
          conversationId: id,
          labelId,
          createdAt: now,
        }))
      );
    }
  }
}

export async function syncConversationAvatar(
  conversationId: number,
  force = false
): Promise<string | null> {
  const id = assertPositiveInt(conversationId, "ID percakapan");
  const [conv] = await db
    .select({
      id: waConversations.id,
      waJid: waConversations.waJid,
      avatarUrl: waConversations.avatarUrl,
    })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!conv) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  if (!force && conv.avatarUrl) {
    return conv.avatarUrl;
  }

  const fetched = await fetchWaProfilePicture(conv.waJid, force);
  if (!fetched) {
    return conv.avatarUrl ?? null;
  }

  const stored = await saveChatMediaBuffer({
    buffer: fetched.buffer,
    mimeType: fetched.mimeType,
    originalName: `avatar-${conv.id}.jpg`,
  });

  await db
    .update(waConversations)
    .set({
      avatarUrl: stored.mediaUrl,
      updatedAt: new Date(),
    })
    .where(eq(waConversations.id, conv.id));

  return stored.mediaUrl;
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

  await db
    .update(waMessages)
    .set({ replyToMessageId: null })
    .where(eq(waMessages.replyToMessageId, id));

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

async function findLatestUnpaidOrderForConversation(conv: {
  customerId: number | null;
  phone: string;
}) {
  let customerId = conv.customerId;
  if (!customerId) {
    const [matchedCustomer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, conv.phone))
      .limit(1);
    customerId = matchedCustomer?.id ?? null;
  }

  if (!customerId) {
    return null;
  }

  const customerOrders = await db.query.orders.findMany({
    where: eq(orders.customerId, customerId),
    with: { status: true, customer: true },
    orderBy: [desc(orders.id)],
    limit: 5,
  });

  return (
    customerOrders.find(
      (ord) => ord.status.code !== "cancel" && ord.totalAmount > ord.paidAmount
    ) ?? null
  );
}

async function executeAdminValidateCommand(input: {
  conv: { id: number; customerId: number | null; phone: string };
  command: ParsedValidateCommand;
  actorName: string;
  requestOrigin?: string | null;
}): Promise<{ confirmationText: string; orderId: number; bookingCode: string }> {
  let targetOrder:
    | (typeof orders.$inferSelect & {
        status: { code: string; label: string };
        customer: { fullNameKtp: string };
      })
    | null = null;

  if (input.command.bookingCode) {
    const found = await db.query.orders.findFirst({
      where: eq(orders.bookingCode, input.command.bookingCode),
      with: { status: true, customer: true },
    });
    targetOrder = found ?? null;
  } else {
    targetOrder = await findLatestUnpaidOrderForConversation(input.conv);
  }

  if (!targetOrder) {
    throw new Error(
      "Tidak ada transaksi belum lunas yang ditemukan untuk pelanggan ini."
    );
  }
  if (targetOrder.status.code === "cancel") {
    throw new Error(
      `Transaksi ${targetOrder.bookingCode} sudah dibatalkan dan tidak dapat divalidasi.`
    );
  }

  const remaining = Math.max(0, targetOrder.totalAmount - targetOrder.paidAmount);
  if (remaining <= 0) {
    throw new Error(`Transaksi ${targetOrder.bookingCode} sudah lunas.`);
  }

  const activeMethods = await db
    .select()
    .from(paymentMethods)
    .where(eq(paymentMethods.isActive, true))
    .orderBy(asc(paymentMethods.sortOrder));

  if (activeMethods.length === 0) {
    throw new Error("Belum ada metode pembayaran aktif di Pengaturan.");
  }

  const hint = input.command.methodHint;
  const chosenMethod =
    (hint
      ? activeMethods.find(
          (m) =>
            m.code.toLowerCase().includes(hint) ||
            m.name.toLowerCase().includes(hint)
        )
      : activeMethods.find((m) => m.code.toLowerCase() === "qris")) ??
    activeMethods[0];

  let amount = remaining;
  let paymentType: "dp" | "settlement" = "settlement";

  if (input.command.amount !== null) {
    amount = input.command.amount;
    paymentType = amount < remaining ? "dp" : "settlement";
  } else if (input.command.isDp) {
    const [dpRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.settingKey, "min_dp_percent"))
      .limit(1);
    const minDpPercent = Number.parseInt(dpRow?.value ?? "", 10);
    if (!Number.isInteger(minDpPercent) || minDpPercent <= 0) {
      throw new Error("Pengaturan Minimal DP (%) belum valid.");
    }
    amount = Math.min(
      remaining,
      Math.ceil((targetOrder.totalAmount * minDpPercent) / 100)
    );
    paymentType = amount < remaining ? "dp" : "settlement";
  }

  const result = await validatePaymentProcess({
    orderId: targetOrder.id,
    paymentMethodId: chosenMethod.id,
    paymentType,
    amount,
    referenceNumber: "WA-VALIDATE",
    notes: `Validasi cepat lewat perintah /validate (${input.actorName})`,
    actorName: input.actorName,
  });

  const invoice = await getOrderInvoiceData(
    targetOrder.id,
    input.requestOrigin
  );
  const firstName =
    targetOrder.customer.fullNameKtp.trim().split(/\s+/)[0] || "Kak";
  const nextRemaining = Math.max(0, targetOrder.totalAmount - result.paidAmount);
  const statusLabel =
    result.newStatusCode === "paid" ? "Sudah Dibayar" : "Menunggu Pelunasan";

  const lines = [
    `Pembayaran untuk booking *${targetOrder.bookingCode}* sebesar *${formatRupiah(amount)}* (${chosenMethod.name}) sudah diverifikasi Admin ya Kak ${firstName}.`,
    nextRemaining > 0
      ? `Status sekarang *${statusLabel}*, sisa tagihan *${formatRupiah(nextRemaining)}*.`
      : `Status pesanan sekarang *${statusLabel}* dan lunas.`,
  ];

  if (invoice.publicUrl) {
    lines.push(`Pantau invoice real-time: ${invoice.publicUrl}`);
  }

  return {
    confirmationText: lines.join("\n\n"),
    orderId: targetOrder.id,
    bookingCode: targetOrder.bookingCode,
  };
}

async function findLatestOrderForConversation(conv: {
  customerId: number | null;
  phone: string;
}) {
  let customerId = conv.customerId;
  if (!customerId) {
    const [matchedCustomer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, conv.phone))
      .limit(1);
    customerId = matchedCustomer?.id ?? null;
  }

  if (!customerId) {
    return null;
  }

  const [latestOrder] = await db.query.orders.findMany({
    where: eq(orders.customerId, customerId),
    with: { status: true, customer: true },
    orderBy: [desc(orders.id)],
    limit: 1,
  });

  return latestOrder ?? null;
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

  let replyTarget: {
    id: number;
    externalId: string | null;
    direction: "inbound" | "outbound";
    senderType: "customer" | "ai" | "admin" | "system";
    body: string;
  } | null = null;

  if (input.replyToMessageId) {
    const targetId = assertPositiveInt(input.replyToMessageId, "ID pesan kutipan");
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
    replyTarget = found;
  }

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

  let replyTarget: {
    id: number;
    externalId: string | null;
    direction: "inbound" | "outbound";
    senderType: "customer" | "ai" | "admin" | "system";
    body: string;
  } | null = null;

  if (input.replyToMessageId) {
    const targetId = assertPositiveInt(input.replyToMessageId, "ID pesan kutipan");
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
    replyTarget = found;
  }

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

async function recordOutboundBubbles(input: {
  conversationId: number;
  senderType: "ai" | "admin" | "system";
  bubbles: string[];
  replyToMessageId?: number | null;
  baseTime?: Date;
}): Promise<void> {
  const baseMs = (input.baseTime ?? new Date()).getTime();
  for (let index = 0; index < input.bubbles.length; index += 1) {
    await db.insert(waMessages).values({
      conversationId: input.conversationId,
      externalId: null,
      replyToMessageId: index === 0 ? (input.replyToMessageId ?? null) : null,
      direction: "outbound",
      senderType: input.senderType,
      messageType: "text",
      body: input.bubbles[index],
      mediaUrl: null,
      deliveryStatus: "sent",
      errorMessage: null,
      createdAt: new Date(baseMs + index),
    });
  }
  await db
    .update(waConversations)
    .set({
      lastMessageAt: new Date(baseMs + Math.max(0, input.bubbles.length - 1)),
      updatedAt: new Date(baseMs + Math.max(0, input.bubbles.length - 1)),
    })
    .where(eq(waConversations.id, input.conversationId));
}

export interface InboundWebhookMedia {
  type: "image" | "video" | "audio" | "document";
  mimeType?: string | null;
  fileName?: string | null;
  base64: string;
}

export interface InboundWebhookBatchItem {
  body: string;
  externalId?: string | null;
  quotedExternalId?: string | null;
  media?: InboundWebhookMedia | null;
  ocrText?: string | null;
  ocrConfidence?: number | null;
  forensics?: PaymentProofForensicsInput | null;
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

      const aiConfig = await getGeminiConfig();
      let finalReply = ocrResult.fallbackReplyText;

      if (aiConfig.autoReplyEnabled && aiConfig.modelName) {
        try {
          const aiReply = await generateRentalAiReply({
            prompt: ocrResult.aiPromptPayload,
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

      const replyBubbles = splitForWhatsAppBubbles(finalReply);
      await recordOutboundBubbles({
        conversationId: conv.id,
        senderType: "ai",
        bubbles: replyBubbles,
        replyToMessageId: primaryQuoteMessageId,
      });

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
      const pendingReply = `Sip ${sapaan}, boleh kirim screenshot bukti transfernya ke sini biar langsung kecek otomatis untuk *${unpaidOrder.bookingCode}*.`;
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
      body: waMessages.body,
    })
    .from(waMessages)
    .where(eq(waMessages.conversationId, conv.id))
    .orderBy(desc(waMessages.createdAt), desc(waMessages.id))
    .limit(10 + batchItems.length);

  const history = recentRows
    .slice(batchItems.length)
    .reverse()
    .map((msg) => ({
      role: msg.direction === "inbound" ? ("user" as const) : ("model" as const),
      text: msg.body,
    }));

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

export async function listWaQuickReplies() {
  return db
    .select({
      id: waQuickReplies.id,
      shortcut: waQuickReplies.shortcut,
      title: waQuickReplies.title,
      content: waQuickReplies.content,
    })
    .from(waQuickReplies)
    .orderBy(asc(waQuickReplies.shortcut), asc(waQuickReplies.id));
}

export interface WaHistoryChatInput {
  waJid: string;
  phone?: string | null;
  displayName?: string | null;
  unreadCount?: number;
  lastMessageAtMs?: number | null;
}

export interface WaHistoryMessageInput {
  waJid: string;
  senderPn?: string | null;
  externalId?: string | null;
  fromMe: boolean;
  timestampMs: number;
  messageType: "text" | "image" | "video" | "audio" | "document";
  body: string;
  quotedExternalId?: string | null;
  mediaMimeType?: string | null;
  mediaFileName?: string | null;
  pushName?: string | null;
}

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
        waJid: jid,
        phone: fallbackPhone,
        displayName: resolvedDisplayName,
        avatarUrl: null,
        mode: isGroup ? "human_takeover" : "ai_auto",
        humanTakeoverUntil: null,
        isPinned: false,
        isMarkedUnread: false,
        adminNotes: null,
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
