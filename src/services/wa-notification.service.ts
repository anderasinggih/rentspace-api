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

    let title = "*NOTIFIKASI ORDER*";
    const extraLines: string[] = [];

    if (input.event === "order_created") {
      title =
        order.source === "whatsapp"
          ? "*PESANAN BARU (WHATSAPP AI)*"
          : "*PESANAN BARU (ADMIN)*";
      extraLines.push(
        `Jadwal: ${formatDateTimeId(order.startAt)} s/d ${formatDateTimeId(order.endAt)}`,
        `Total: *${formatRupiah(order.totalAmount)}*`
      );
    } else if (input.event === "order_rescheduled") {
      title = "*JADWAL PESANAN DIUBAH*";
      extraLines.push(
        `Jadwal Baru: ${formatDateTimeId(order.startAt)} s/d ${formatDateTimeId(order.endAt)}`,
        `Total: *${formatRupiah(order.totalAmount)}*`
      );
    } else if (input.event === "order_reopened") {
      title = "*PESANAN DIAKTIFKAN KEMBALI*";
      extraLines.push(
        `Jadwal: ${formatDateTimeId(order.startAt)} s/d ${formatDateTimeId(order.endAt)}`,
        `Total: *${formatRupiah(order.totalAmount)}*`
      );
    } else if (input.event === "payment_claim") {
      title = "*KLAIM PEMBAYARAN PELANGGAN*";
      extraLines.push(
        `Sisa Tagihan: *${formatRupiah(remaining)}*`,
        "Cek mutasi lalu balas */validate* di chat pelanggan."
      );
    } else if (input.event === "payment_validated") {
      title =
        remaining === 0
          ? "*PEMBAYARAN LUNAS*"
          : "*PEMBAYARAN TERVALIDASI (DP)*";
      if (input.amount !== undefined) {
        extraLines.push(
          `Masuk: *${formatRupiah(input.amount)}*${input.methodName ? ` (${input.methodName})` : ""}`
        );
      }
      extraLines.push(`Sisa Tagihan: *${formatRupiah(remaining)}*`);
    } else if (input.event === "unit_handed_over") {
      title = "*SERAH TERIMA UNIT (DISEWA)*";
      extraLines.push(`Kembali: ${formatDateTimeId(order.endAt)}`);
    } else if (input.event === "order_completed") {
      title = "*ORDER SELESAI (UNIT KEMBALI)*";
      if (input.penaltyAmount && input.penaltyAmount > 0) {
        extraLines.push(`Denda Telat: *${formatRupiah(input.penaltyAmount)}*`);
      }
      extraLines.push(`Total Akhir: *${formatRupiah(order.totalAmount)}*`);
    } else if (input.event === "order_cancelled") {
      title = "*PESANAN DIBATALKAN*";
      if (input.reason) {
        extraLines.push(`Alasan: ${input.reason}`);
      }
    }

    const lines = [
      title,
      `Kode: *${order.bookingCode}*`,
      `Status: *${order.status.label}*`,
      `Penyewa: ${order.customer.fullNameKtp} (${order.customer.phone})`,
      `Cabang: ${order.branch.name}`,
      `Unit: ${unitSummary}`,
      ...extraLines,
    ];

    if (input.actorName) {
      lines.push(`Oleh: ${input.actorName}`);
    }

    await sendGroupNotification(lines.join("\n"));
  } catch (error) {
    console.error(
      "[RentalPlus Group Notify] Error menyusun notifikasi:",
      error instanceof Error ? error.message : String(error)
    );
  }
}
