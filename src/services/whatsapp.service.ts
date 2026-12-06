import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  customers,
  orders,
  paymentMethods,
  waConversations,
  waMessages,
} from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import {
  detectQrisPaymentRequest,
  formatTextForWhatsApp,
  isAdminHandoffRequest,
  isInvoiceLinkRequest,
  isPaymentClaimMessage,
  normalizePhoneTo08,
  parseAdminValidateCommand,
  type ParsedValidateCommand,
} from "@/lib/whatsapp-format";
import { generateRentalAiReply, getGeminiConfig } from "./gemini.service";
import { getOrderInvoiceData } from "./invoice.service";
import { validatePaymentProcess } from "./order-process.service";
import { notifyOrderLifecycleEvent } from "./wa-notification.service";
import {
  sendWaImageMessage,
  sendWaTextMessage,
} from "./wa-gateway.service";

export interface WaConversationSummaryView {
  id: number;
  waJid: string;
  phone: string;
  displayName: string | null;
  customerId: number | null;
  customerName: string | null;
  mode: "ai_auto" | "human_takeover";
  humanTakeoverUntil: string | null;
  lastMessageAt: string;
  unreadCount: number;
  lastMessagePreview: string | null;
}

export interface WaMessageView {
  id: number;
  conversationId: number;
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "admin" | "system";
  messageType: "text" | "image" | "document";
  body: string;
  mediaUrl: string | null;
  deliveryStatus: "queued" | "sent" | "delivered" | "failed";
  errorMessage: string | null;
  createdAt: string;
}

export interface WaConversationDetailView {
  conversation: WaConversationSummaryView;
  messages: WaMessageView[];
  customerOrders: Array<{
    id: number;
    bookingCode: string;
    statusLabel: string;
    totalAmount: number;
    paidAmount: number;
  }>;
}

export async function listWaConversations(): Promise<
  WaConversationSummaryView[]
> {
  const rows = await db.query.waConversations.findMany({
    with: {
      customer: true,
      messages: {
        orderBy: [desc(waMessages.id)],
        limit: 1,
      },
    },
    orderBy: [desc(waConversations.lastMessageAt), desc(waConversations.id)],
  });

  return rows.map((row) => ({
    id: row.id,
    waJid: row.waJid,
    phone: row.phone,
    displayName: row.displayName,
    customerId: row.customerId,
    customerName: row.customer?.fullNameKtp ?? null,
    mode: row.mode,
    humanTakeoverUntil: row.humanTakeoverUntil
      ? row.humanTakeoverUntil.toISOString()
      : null,
    lastMessageAt: row.lastMessageAt.toISOString(),
    unreadCount: row.unreadCount,
    lastMessagePreview: row.messages[0]?.body ?? null,
  }));
}

export async function getWaConversationDetail(
  conversationId: number,
  markAsRead = true
): Promise<WaConversationDetailView> {
  const id = assertPositiveInt(conversationId, "ID percakapan");

  const row = await db.query.waConversations.findFirst({
    where: eq(waConversations.id, id),
    with: {
      customer: true,
      messages: {
        orderBy: [asc(waMessages.id)],
      },
    },
  });

  if (!row) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  if (markAsRead && row.unreadCount > 0) {
    await db
      .update(waConversations)
      .set({ unreadCount: 0, updatedAt: new Date() })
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

  return {
    conversation: {
      id: row.id,
      waJid: row.waJid,
      phone: row.phone,
      displayName: row.displayName,
      customerId: row.customerId,
      customerName: row.customer?.fullNameKtp ?? null,
      mode: row.mode,
      humanTakeoverUntil: row.humanTakeoverUntil
        ? row.humanTakeoverUntil.toISOString()
        : null,
      lastMessageAt: row.lastMessageAt.toISOString(),
      unreadCount: markAsRead ? 0 : row.unreadCount,
      lastMessagePreview:
        row.messages[row.messages.length - 1]?.body ?? null,
    },
    messages: row.messages.map((msg) => ({
      id: msg.id,
      conversationId: msg.conversationId,
      direction: msg.direction,
      senderType: msg.senderType,
      messageType: msg.messageType,
      body: msg.body,
      mediaUrl: msg.mediaUrl,
      deliveryStatus: msg.deliveryStatus,
      errorMessage: msg.errorMessage,
      createdAt: msg.createdAt.toISOString(),
    })),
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
  const id = assertPositiveInt(conversationId, "ID percakapan");
  const [existing] = await db
    .select({ id: waConversations.id })
    .from(waConversations)
    .where(eq(waConversations.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Percakapan WhatsApp tidak ditemukan.");
  }

  await db
    .update(waConversations)
    .set({
      mode,
      humanTakeoverUntil: null,
      updatedAt: new Date(),
    })
    .where(eq(waConversations.id, id));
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
    const sent = await sendWaTextMessage({ target: conv.waJid, text: outgoingText });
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
          humanTakeoverUntil: null,
          lastMessageAt: now,
          unreadCount: 0,
          updatedAt: now,
        })
        .where(eq(waConversations.id, conversationId)),
    ]);

    return {
      id: inserted.id,
      conversationId,
      direction: "outbound",
      senderType: "admin",
      messageType: "text",
      body: outgoingText,
      mediaUrl: null,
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
      mediaUrl: `/orders/${orderId}/invoice`,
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

export async function handleInboundWaWebhook(input: {
  waJid: string;
  body: string;
  pushName?: string | null;
  externalId?: string | null;
  fromMe?: boolean;
  requestOrigin?: string | null;
}): Promise<{
  conversationId: number;
  shouldReply: boolean;
  replyText: string | null;
  attachments: Array<{ imageDataUrl: string; caption: string }>;
  mode: "ai_auto" | "human_takeover";
}> {
  const waJid = assertNonEmpty(input.waJid, "WhatsApp JID");
  const body = assertNonEmpty(input.body, "Isi pesan masuk");
  const phone08 =
    normalizePhoneTo08(waJid) ?? waJid.split("@")[0]?.slice(0, 24) ?? "unknown";
  const now = new Date();

  let [conv] = await db
    .select()
    .from(waConversations)
    .where(eq(waConversations.waJid, waJid))
    .limit(1);

  if (!conv) {
    const [matchedCustomer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, phone08))
      .limit(1);

    const [created] = await db
      .insert(waConversations)
      .values({
        customerId: matchedCustomer?.id ?? null,
        waJid,
        phone: phone08,
        displayName: input.pushName?.trim() || null,
        mode: input.fromMe ? "human_takeover" : "ai_auto",
        humanTakeoverUntil: input.fromMe
          ? new Date(now.getTime() + 30 * 60 * 1000)
          : null,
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
  }

  if (input.fromMe) {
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
        attachments: [],
        mode: conv.mode,
      };
    }

    const takeoverUntil = new Date(now.getTime() + 30 * 60 * 1000);
    await Promise.all([
      db.insert(waMessages).values({
        conversationId: conv.id,
        externalId: input.externalId ?? null,
        direction: "outbound",
        senderType: "admin",
        messageType: "text",
        body,
        mediaUrl: null,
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
      attachments: [],
      mode: "human_takeover",
    };
  }

  await Promise.all([
    db.insert(waMessages).values({
      conversationId: conv.id,
      externalId: input.externalId ?? null,
      direction: "inbound",
      senderType: "customer",
      messageType: "text",
      body,
      mediaUrl: null,
      deliveryStatus: "delivered",
      errorMessage: null,
      createdAt: now,
    }),
    db
      .update(waConversations)
      .set({
        displayName: input.pushName?.trim() || conv.displayName,
        lastMessageAt: now,
        unreadCount: sql`${waConversations.unreadCount} + 1`,
        updatedAt: now,
      })
      .where(eq(waConversations.id, conv.id)),
  ]);

  if (isAdminHandoffRequest(body)) {
    const handoffText =
      "Baik Kak, percakapan ini langsung kami alihkan ke Admin ya. Mohon tunggu sebentar, Admin segera membalas.";
    await Promise.all([
      db
        .update(waConversations)
        .set({
          mode: "human_takeover",
          humanTakeoverUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(waConversations.id, conv.id)),
      db.insert(waMessages).values({
        conversationId: conv.id,
        externalId: null,
        direction: "outbound",
        senderType: "system",
        messageType: "text",
        body: handoffText,
        mediaUrl: null,
        deliveryStatus: "sent",
        errorMessage: null,
        createdAt: new Date(),
      }),
    ]);

    return {
      conversationId: conv.id,
      shouldReply: true,
      replyText: handoffText,
      attachments: [],
      mode: "human_takeover",
    };
  }

  const takeoverExpired =
    conv.mode === "human_takeover" &&
    conv.humanTakeoverUntil !== null &&
    conv.humanTakeoverUntil.getTime() <= now.getTime();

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
      attachments: [],
      mode: "human_takeover",
    };
  }

  if (isPaymentClaimMessage(body)) {
    const unpaidOrder = await findLatestUnpaidOrderForConversation(conv);
    if (unpaidOrder) {
      const firstName =
        unpaidOrder.customer.fullNameKtp.trim().split(/\s+/)[0] || "Kak";
      const pendingReply = `Sip kak ${firstName}, pembayaran untuk *${unpaidOrder.bookingCode}* aku infoin ke admin dulu ya buat dicek mutasinya. Kalau belum kirim bukti transfer, boleh kirim ke sini juga.`;
      const replyNow = new Date();

      await Promise.all([
        db.insert(waMessages).values({
          conversationId: conv.id,
          externalId: null,
          direction: "outbound",
          senderType: "ai",
          messageType: "text",
          body: pendingReply,
          mediaUrl: null,
          deliveryStatus: "sent",
          errorMessage: null,
          createdAt: replyNow,
        }),
        db
          .update(waConversations)
          .set({
            lastMessageAt: replyNow,
            updatedAt: replyNow,
          })
          .where(eq(waConversations.id, conv.id)),
      ]);

      void notifyOrderLifecycleEvent({
        orderId: unpaidOrder.id,
        event: "payment_claim",
      });

      return {
        conversationId: conv.id,
        shouldReply: true,
        replyText: pendingReply,
        attachments: [],
        mode: "ai_auto",
      };
    }
  }

  if (isInvoiceLinkRequest(body)) {
    const latestOrder = await findLatestOrderForConversation(conv);
    if (latestOrder) {
      const invoice = await getOrderInvoiceData(
        latestOrder.id,
        input.requestOrigin
      );
      const firstName =
        invoice.order.customer.fullNameKtp.trim().split(/\s+/)[0] || "Kak";
      const lines = [
        `Ini link invoice buat pesanan *${invoice.order.bookingCode}* ya kak ${firstName} (status sekarang *${invoice.order.status.label}*, sisa tagihan *${formatRupiah(invoice.order.remainingAmount)}*):`,
        invoice.publicUrl ?? invoice.publicPath,
      ];
      const invoiceLinkReply = lines.join("\n\n");
      const replyNow = new Date();

      await Promise.all([
        db.insert(waMessages).values({
          conversationId: conv.id,
          externalId: null,
          direction: "outbound",
          senderType: "ai",
          messageType: "text",
          body: invoiceLinkReply,
          mediaUrl: null,
          deliveryStatus: "sent",
          errorMessage: null,
          createdAt: replyNow,
        }),
        db
          .update(waConversations)
          .set({
            lastMessageAt: replyNow,
            updatedAt: replyNow,
          })
          .where(eq(waConversations.id, conv.id)),
      ]);

      return {
        conversationId: conv.id,
        shouldReply: true,
        replyText: invoiceLinkReply,
        attachments: [],
        mode: "ai_auto",
      };
    }
  }

  const qrisIntent = detectQrisPaymentRequest(body);
  if (qrisIntent.requested) {
    let customerId = conv.customerId;
    if (!customerId) {
      const [matchedCustomer] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.phone, conv.phone))
        .limit(1);
      customerId = matchedCustomer?.id ?? null;
    }

    if (customerId) {
      const customerOrders = await db.query.orders.findMany({
        where: eq(orders.customerId, customerId),
        with: { status: true },
        orderBy: [desc(orders.id)],
        limit: 5,
      });

      const unpaidOrder = customerOrders.find(
        (ord) => ord.status.code !== "cancel" && ord.totalAmount > ord.paidAmount
      );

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

        const firstName =
          invoice.order.customer.fullNameKtp.trim().split(/\s+/)[0] || "Kak";

        if (selectedQris) {
          const replyLines = [
            `Siap Kak ${firstName}, ini QRIS Dinamis untuk booking *${invoice.order.bookingCode}* (${selectedQris.label}) nominal *${formatRupiah(selectedQris.amount)}* a.n. *${selectedQris.merchantName}*.`,
            "Nominalnya sudah otomatis terisi, tinggal scan aja ya. Kalau sudah transfer, kirim bukti pembayarannya ke sini.",
          ];
          if (invoice.publicUrl) {
            replyLines.push(`Pantau status transaksi: ${invoice.publicUrl}`);
          }

          const replyText = replyLines.join("\n\n");
          const caption = `QRIS Dinamis ${invoice.order.bookingCode} (${selectedQris.label}) - ${formatRupiah(selectedQris.amount)} (${selectedQris.merchantName})`;
          const attachments = [
            { imageDataUrl: selectedQris.dataUrl, caption },
          ];
          const replyNow = new Date();

          await Promise.all([
            db.insert(waMessages).values({
              conversationId: conv.id,
              externalId: null,
              direction: "outbound",
              senderType: "ai",
              messageType: "text",
              body: replyText,
              mediaUrl: null,
              deliveryStatus: "sent",
              errorMessage: null,
              createdAt: replyNow,
            }),
            db.insert(waMessages).values({
              conversationId: conv.id,
              externalId: null,
              direction: "outbound",
              senderType: "ai",
              messageType: "image",
              body: caption,
              mediaUrl: `/orders/${unpaidOrder.id}/invoice`,
              deliveryStatus: "sent",
              errorMessage: null,
              createdAt: replyNow,
            }),
            db
              .update(waConversations)
              .set({
                lastMessageAt: replyNow,
                updatedAt: replyNow,
              })
              .where(eq(waConversations.id, conv.id)),
          ]);

          return {
            conversationId: conv.id,
            shouldReply: true,
            replyText,
            attachments,
            mode: "ai_auto",
          };
        }
      }
    }
  }

  const aiConfig = await getGeminiConfig();
  if (!aiConfig.autoReplyEnabled || !aiConfig.modelName) {
    return {
      conversationId: conv.id,
      shouldReply: false,
      replyText: null,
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
    .orderBy(desc(waMessages.id))
    .limit(11);

  const history = recentRows
    .slice(1)
    .reverse()
    .map((msg) => ({
      role: msg.direction === "inbound" ? ("user" as const) : ("model" as const),
      text: msg.body,
    }));

  const aiReply = await generateRentalAiReply({
    prompt: body,
    history,
    conversationId: conv.id,
    senderPhone: conv.phone,
    requestOrigin: input.requestOrigin,
    includeLiveContext: true,
    enableTools: true,
  });

  const formattedReply = formatTextForWhatsApp(aiReply.replyText);
  const attachments = aiReply.qrisAttachments.map((att) => ({
    imageDataUrl: att.imageDataUrl,
    caption: att.caption,
  }));

  const replyNow = new Date();
  await Promise.all([
    db.insert(waMessages).values({
      conversationId: conv.id,
      externalId: null,
      direction: "outbound",
      senderType: "ai",
      messageType: "text",
      body: formattedReply,
      mediaUrl: null,
      deliveryStatus: "sent",
      errorMessage: null,
      createdAt: replyNow,
    }),
    ...attachments.map((att) =>
      db.insert(waMessages).values({
        conversationId: conv.id,
        externalId: null,
        direction: "outbound",
        senderType: "ai",
        messageType: "image",
        body: att.caption,
        mediaUrl: null,
        deliveryStatus: "sent",
        errorMessage: null,
        createdAt: replyNow,
      })
    ),
    db
      .update(waConversations)
      .set({
        lastMessageAt: replyNow,
        updatedAt: replyNow,
      })
      .where(eq(waConversations.id, conv.id)),
  ]);

  return {
    conversationId: conv.id,
    shouldReply: true,
    replyText: formattedReply,
    attachments,
    mode: "ai_auto",
  };
}
