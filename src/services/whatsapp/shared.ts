import "server-only";
import { asc, desc, eq } from "drizzle-orm";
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
import { getRequiredSetting } from "@/lib/settings";
import {
  computeTakeoverDeadline,
  parseTakeoverTimeoutMinutes,
} from "@/lib/takeover";
import type { ParsedValidateCommand } from "@/lib/whatsapp-format";
import { getOrderInvoiceData } from "../invoice.service";
import { hydrateOrders } from "../db-hydrate.service";
import { validatePaymentProcess } from "../order-process.service";

export function formatMessagePreview(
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

export async function getTakeoverDeadlineFromSettings(
  now: Date
): Promise<Date | null> {
  const raw = await getRequiredSetting("ai_human_takeover_minutes");
  const minutes = parseTakeoverTimeoutMinutes(raw);
  return computeTakeoverDeadline(now, minutes);
}

export async function findLatestUnpaidOrderForConversation(conv: {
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

  const customerOrders = await db
    .select()
    .from(orders)
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.id))
    .limit(5)
    .then(hydrateOrders);

  return (
    customerOrders.find(
      (ord) => ord.status.code !== "cancel" && ord.totalAmount > ord.paidAmount
    ) ?? null
  );
}

export async function findLatestOrderForConversation(conv: {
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

  const [latestOrder] = await db
    .select()
    .from(orders)
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.id))
    .limit(1)
    .then(hydrateOrders);

  return latestOrder ?? null;
}

export async function executeAdminValidateCommand(input: {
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
    const [found] = await db
      .select()
      .from(orders)
      .where(eq(orders.bookingCode, input.command.bookingCode))
      .limit(1)
      .then(hydrateOrders);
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

  const remaining = Math.max(
    0,
    targetOrder.totalAmount - targetOrder.paidAmount
  );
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

export async function recordOutboundBubbles(input: {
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
  const endDate = new Date(baseMs + Math.max(0, input.bubbles.length - 1));
  await db
    .update(waConversations)
    .set({
      lastMessageAt: endDate,
      updatedAt: endDate,
    })
    .where(eq(waConversations.id, input.conversationId));
}
