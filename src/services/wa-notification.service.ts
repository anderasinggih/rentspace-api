import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings, orders } from "@/db/schema";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { sendWaTextMessage } from "./wa-gateway.service";

export async function sendGroupNotification(message: string): Promise<boolean> {
  const text = message.trim();
  if (!text) {
    return false;
  }

  try {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.settingKey, "notification_group_jid"))
      .limit(1);

    const groupJid = row?.value.trim() ?? "";
    if (!groupJid || !groupJid.endsWith("@g.us")) {
      return false;
    }

    await sendWaTextMessage({ target: groupJid, text });
    return true;
  } catch (error) {
    console.error(
      "[RentalPlus Group Notify] Gagal kirim notifikasi grup:",
      error instanceof Error ? error.message : String(error)
    );
    return false;
  }
}

export async function notifyOrderLifecycleEvent(input: {
  orderId: number;
  event:
    | "order_created"
    | "order_rescheduled"
    | "order_reopened"
    | "payment_claim"
    | "payment_validated"
    | "unit_handed_over"
    | "order_completed"
    | "order_cancelled";
  amount?: number;
  methodName?: string;
  penaltyAmount?: number;
  reason?: string;
  actorName?: string;
}): Promise<void> {
  try {
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: {
        customer: true,
        branch: true,
        status: true,
        items: {
          with: { unit: { with: { unitModel: true } } },
        },
      },
    });

    if (!order) {
      return;
    }

    const unitSummary = order.items
      .map((item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`)
      .join(", ");
    const remaining = Math.max(0, order.totalAmount - order.paidAmount);

    let title = "📌 *Update Pesanan*";
    const detailLines: string[] = [];

    if (input.event === "order_created") {
      title =
        order.source === "whatsapp"
          ? "🆕 *Pesanan Baru (WA)*"
          : "🆕 *Pesanan Baru (Admin)*";
      detailLines.push(
        `Jadwal: ${formatDateTimeId(order.startAt)} - ${formatDateTimeId(order.endAt)}`,
        `Total: *${formatRupiah(order.totalAmount)}* · ${order.status.label}`
      );
      if (order.notes?.trim()) {
        detailLines.push(`Catatan: ${order.notes.trim()}`);
      }
    } else if (input.event === "order_rescheduled") {
      title = "🗓️ *Jadwal Diubah*";
      detailLines.push(
        `Jadwal baru: ${formatDateTimeId(order.startAt)} - ${formatDateTimeId(order.endAt)}`,
        `Total: *${formatRupiah(order.totalAmount)}*`
      );
    } else if (input.event === "order_reopened") {
      title = "🔄 *Pesanan Aktif Lagi*";
      detailLines.push(
        `Jadwal: ${formatDateTimeId(order.startAt)} - ${formatDateTimeId(order.endAt)}`,
        `Total: *${formatRupiah(order.totalAmount)}*`
      );
    } else if (input.event === "payment_claim") {
      title = "💳 *Klaim Bayar Masuk*";
      detailLines.push(
        `Sisa tagihan: *${formatRupiah(remaining)}*`,
        `_Cek mutasi lalu balas /validate di chat pelanggan_`
      );
    } else if (input.event === "payment_validated") {
      title =
        remaining === 0 ? "✅ *Pembayaran Lunas*" : "✅ *Pembayaran DP Masuk*";
      const masukPart =
        input.amount !== undefined
          ? `Masuk *${formatRupiah(input.amount)}*${input.methodName ? ` (${input.methodName})` : ""} · `
          : "";
      detailLines.push(`${masukPart}Sisa *${formatRupiah(remaining)}*`);
    } else if (input.event === "unit_handed_over") {
      title = "📲 *Unit Diambil*";
      detailLines.push(
        `Kembali: ${formatDateTimeId(order.endAt)} · Sisa *${formatRupiah(remaining)}*`
      );
    } else if (input.event === "order_completed") {
      title = "🏁 *Sewa Selesai*";
      const dendaPart =
        input.penaltyAmount && input.penaltyAmount > 0
          ? ` · Denda *${formatRupiah(input.penaltyAmount)}*`
          : "";
      detailLines.push(
        `Total akhir: *${formatRupiah(order.totalAmount)}*${dendaPart}`
      );
    } else if (input.event === "order_cancelled") {
      title = "❌ *Pesanan Dibatalkan*";
      if (input.reason) {
        detailLines.push(`Alasan: ${input.reason}`);
      }
    }

    const lines = [
      `${title} — \`${order.bookingCode}\``,
      `${order.customer.fullNameKtp} (${order.customer.phone})`,
      `${unitSummary} · ${order.branch.name}`,
      ...detailLines,
    ];

    if (input.actorName) {
      lines.push(`_Oleh: ${input.actorName}_`);
    }

    await sendGroupNotification(lines.join("\n"));
  } catch (error) {
    console.error(
      "[RentalPlus Group Notify] Error menyusun notifikasi:",
      error instanceof Error ? error.message : String(error)
    );
  }
}
