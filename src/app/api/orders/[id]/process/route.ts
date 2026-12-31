import { NextRequest, NextResponse } from "next/server";
import {
  getApiErrorStatus,
  getMysqlErrorMessage,
  requireApiPermission,
} from "@/lib/api-auth";
import { formatRupiah } from "@/lib/format";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";
import { assertOrderBranchAccess } from "@/services/branch-guard.service";
import {
  cancelOrderProcess,
  completeReturnProcess,
  handoverUnitProcess,
  payAndHandoverProcess,
  validatePaymentProcess,
} from "@/services/order-process.service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } =
    await requireApiPermission("orders.process");
  if (errorResponse || !session) {
    return errorResponse;
  }

  try {
    const { id } = await context.params;
    const orderId = assertPositiveInt(id, "ID transaksi");
    const orderBranchId = await assertOrderBranchAccess(session, orderId);
    const body = (await request.json()) as Record<string, unknown>;
    const action = assertNonEmpty(body.action, "Aksi proses");

    if (action === "validate_payment") {
      const paymentMethodId = assertPositiveInt(
        body.paymentMethodId,
        "Metode pembayaran"
      );
      const paymentType = assertNonEmpty(
        body.paymentType,
        "Tipe pembayaran"
      ) as "dp" | "settlement" | "penalty" | "refund";
      if (!["dp", "settlement", "penalty", "refund"].includes(paymentType)) {
        return NextResponse.json(
          { error: "Tipe pembayaran tidak valid." },
          { status: 400 }
        );
      }
      const amount = assertPositiveInt(body.amount, "Nominal pembayaran");
      const referenceNumber =
        typeof body.referenceNumber === "string" &&
        body.referenceNumber.trim().length > 0
          ? body.referenceNumber.trim()
          : null;
      const notes =
        typeof body.notes === "string" && body.notes.trim().length > 0
          ? body.notes.trim()
          : null;

      const result = await validatePaymentProcess({
        orderId,
        paymentMethodId,
        paymentType,
        amount,
        referenceNumber,
        notes,
        actorName: session.displayName,
      });
      await recordActivity({
        actorType: "admin",
        actorUserId: session.userId,
        actorName: session.displayName,
        branchId: orderBranchId,
        module: "orders",
        action: "order.payment_validated",
        entityType: "order",
        entityId: String(orderId),
        entityLabel: `Order #${orderId}`,
        entityHref: `/orders/${orderId}/invoice`,
        summary: `Memvalidasi pembayaran (${paymentType}) sebesar ${formatRupiah(amount)} untuk transaksi #${orderId}`,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "pay_and_handover") {
      const paymentMethodId = assertPositiveInt(
        body.paymentMethodId,
        "Metode pembayaran"
      );
      const rawType = assertNonEmpty(
        body.paymentType ?? "settlement",
        "Tipe pembayaran"
      );
      if (rawType !== "dp" && rawType !== "settlement") {
        return NextResponse.json(
          { error: "Tipe pembayaran walk-in harus 'dp' atau 'settlement'." },
          { status: 400 }
        );
      }
      const amount = assertPositiveInt(body.amount, "Nominal pembayaran");
      const referenceNumber =
        typeof body.referenceNumber === "string" &&
        body.referenceNumber.trim().length > 0
          ? body.referenceNumber.trim()
          : null;
      const notes =
        typeof body.notes === "string" && body.notes.trim().length > 0
          ? body.notes.trim()
          : null;

      const result = await payAndHandoverProcess({
        orderId,
        paymentMethodId,
        paymentType: rawType,
        amount,
        referenceNumber,
        notes,
        actorName: session.displayName,
      });
      await recordActivity({
        actorType: "admin",
        actorUserId: session.userId,
        actorName: session.displayName,
        branchId: orderBranchId,
        module: "orders",
        action: "order.pay_and_handover",
        entityType: "order",
        entityId: String(orderId),
        entityLabel: `Order #${orderId}`,
        entityHref: `/orders/${orderId}/invoice`,
        summary: `Menerima bayar ${formatRupiah(amount)} dan langsung menyerahkan unit transaksi #${orderId}`,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "handover") {
      const notes =
        typeof body.notes === "string" && body.notes.trim().length > 0
          ? body.notes.trim()
          : null;
      await handoverUnitProcess({
        orderId,
        notes,
        actorName: session.displayName,
      });
      await recordActivity({
        actorType: "admin",
        actorUserId: session.userId,
        actorName: session.displayName,
        branchId: orderBranchId,
        module: "orders",
        action: "order.handover",
        entityType: "order",
        entityId: String(orderId),
        entityLabel: `Order #${orderId}`,
        entityHref: `/orders/${orderId}/invoice`,
        summary: `Menyerahkan unit transaksi #${orderId} ke penyewa`,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "complete_return") {
      const returnedAt = body.returnedAt
        ? new Date(String(body.returnedAt))
        : new Date();
      if (Number.isNaN(returnedAt.getTime())) {
        return NextResponse.json(
          { error: "Waktu pengembalian tidak valid." },
          { status: 400 }
        );
      }
      const manualPenaltyAmount =
        body.manualPenaltyAmount !== undefined &&
        body.manualPenaltyAmount !== null &&
        String(body.manualPenaltyAmount).trim() !== ""
          ? Number.parseInt(String(body.manualPenaltyAmount), 10)
          : null;
      const notes =
        typeof body.notes === "string" && body.notes.trim().length > 0
          ? body.notes.trim()
          : null;

      const result = await completeReturnProcess({
        orderId,
        returnedAt,
        manualPenaltyAmount,
        notes,
        actorName: session.displayName,
      });
      await recordActivity({
        actorType: "admin",
        actorUserId: session.userId,
        actorName: session.displayName,
        branchId: orderBranchId,
        module: "orders",
        action: "order.returned",
        entityType: "order",
        entityId: String(orderId),
        entityLabel: `Order #${orderId}`,
        entityHref: `/orders/${orderId}/invoice`,
        summary: `Menyelesaikan pengembalian unit transaksi #${orderId}`,
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "cancel") {
      const reason = assertNonEmpty(body.reason, "Alasan pembatalan");
      await cancelOrderProcess({
        orderId,
        reason,
        actorName: session.displayName,
      });
      await recordActivity({
        actorType: "admin",
        actorUserId: session.userId,
        actorName: session.displayName,
        branchId: orderBranchId,
        module: "orders",
        action: "order.cancelled",
        entityType: "order",
        entityId: String(orderId),
        entityLabel: `Order #${orderId}`,
        entityHref: `/orders/${orderId}/invoice`,
        summary: `Membatalkan transaksi #${orderId}: ${reason}`,
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: "Aksi proses bisnis tidak dikenali." },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: getMysqlErrorMessage(error, "Gagal menjalankan proses transaksi.") },
      { status: getApiErrorStatus(error) }
    );
  }
}
