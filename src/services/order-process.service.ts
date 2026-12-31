import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  appSettings,
  financialCategories,
  financialTransactions,
  orderHistories,
  orders,
  orderStatuses,
  payments,
  promos,
  promoUsages,
} from "@/db/schema";
import { computeLatePenalty } from "@/lib/penalty";
import { findBusyUnitIds, type DbExecutor } from "./availability.service";
import { notifyOrderLifecycleEvent } from "./wa-notification.service";

async function getRequiredNumberSetting(
  executor: DbExecutor,
  key: string,
  label: string
): Promise<number> {
  const [row] = await executor
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.settingKey, key))
    .limit(1);

  if (!row) {
    throw new Error(`Pengaturan "${label}" belum dikonfigurasi.`);
  }
  const num = Number.parseInt(row.value, 10);
  if (!Number.isInteger(num) || num < 0) {
    throw new Error(`Pengaturan "${label}" tidak valid.`);
  }
  return num;
}

async function getStatusByCode(executor: DbExecutor, code: string) {
  const [status] = await executor
    .select()
    .from(orderStatuses)
    .where(eq(orderStatuses.code, code))
    .limit(1);

  if (!status) {
    throw new Error(`Status sewa "${code}" tidak ditemukan.`);
  }
  return status;
}

async function getFinancialCategoryByCode(executor: DbExecutor, code: string) {
  const [category] = await executor
    .select()
    .from(financialCategories)
    .where(eq(financialCategories.code, code))
    .limit(1);

  if (!category) {
    throw new Error(`Kategori keuangan "${code}" tidak ditemukan.`);
  }
  return category;
}

export async function validatePaymentProcess(input: {
  orderId: number;
  paymentMethodId: number;
  paymentType: "dp" | "settlement" | "penalty" | "refund";
  amount: number;
  referenceNumber?: string | null;
  proofImageHash?: string | null;
  fraudRiskScore?: number | null;
  notes?: string | null;
  actorName: string;
}): Promise<{ newStatusCode: string; paidAmount: number }> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("Nominal pembayaran harus lebih dari 0.");
  }

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for("update");

    const order = await tx.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { status: true },
    });

    if (!order) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    if (order.status.code === "cancel") {
      throw new Error("Transaksi yang dibatalkan tidak dapat divalidasi pembayarannya.");
    }

    const now = new Date();
    const [insertedPayment] = await tx
      .insert(payments)
      .values({
        orderId: order.id,
        paymentMethodId: input.paymentMethodId,
        paymentType: input.paymentType,
        amount: input.amount,
        referenceNumber: input.referenceNumber ?? null,
        proofImageHash: input.proofImageHash ?? null,
        fraudRiskScore:
          typeof input.fraudRiskScore === "number"
            ? input.fraudRiskScore
            : null,
        notes: input.notes ?? null,
        paidAt: now,
        createdAt: now,
      })
      .$returningId();

    const categoryCode =
      input.paymentType === "refund"
        ? "refund_expense"
        : input.paymentType === "penalty"
          ? "penalty_income"
          : "rental_income";

    const finCat = await getFinancialCategoryByCode(tx, categoryCode);

    await tx.insert(financialTransactions).values({
      branchId: order.branchId,
      categoryId: finCat.id,
      orderId: order.id,
      paymentId: insertedPayment.id,
      direction: finCat.direction,
      amount: input.amount,
      description: `${finCat.name} (${order.bookingCode})`,
      transactionDate: now,
      createdAt: now,
    });

    const nextPaidAmount =
      input.paymentType === "refund"
        ? Math.max(0, order.paidAmount - input.amount)
        : order.paidAmount + input.amount;

    let nextStatusId = order.statusId;
    let nextStatusCode = order.status.code;
    if (order.status.code === "pending" && input.paymentType !== "refund") {
      const paidStatus = await getStatusByCode(tx, "paid");
      nextStatusId = paidStatus.id;
      nextStatusCode = paidStatus.code;
    }

    await tx
      .update(orders)
      .set({
        paidAmount: nextPaidAmount,
        statusId: nextStatusId,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderHistories).values({
      orderId: order.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "validate_payment",
      diffJson: JSON.stringify({
        paymentType: input.paymentType,
        amount: input.amount,
        previousStatus: order.status.code,
        nextStatus: nextStatusCode,
        paidAmount: nextPaidAmount,
      }),
      createdAt: now,
    });

    return { newStatusCode: nextStatusCode, paidAmount: nextPaidAmount };
  });

  if (input.paymentType !== "refund") {
    void notifyOrderLifecycleEvent({
      orderId: input.orderId,
      event: "payment_validated",
      amount: input.amount,
      actorName: input.actorName,
    });
  }

  return result;
}

export async function handoverUnitProcess(input: {
  orderId: number;
  notes?: string | null;
  actorName: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { status: true },
    });

    if (!order) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    if (order.status.code !== "paid" && order.status.code !== "pending") {
      throw new Error(
        `Serah terima unit hanya dapat dilakukan saat status 'pending' atau 'paid' (saat ini: ${order.status.code}).`
      );
    }

    const rentStatus = await getStatusByCode(tx, "rent");
    const now = new Date();

    await tx
      .update(orders)
      .set({
        statusId: rentStatus.id,
        handedOverAt: now,
        notes: input.notes ?? order.notes,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderHistories).values({
      orderId: order.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "handover_unit",
      diffJson: JSON.stringify({
        previousStatus: order.status.code,
        nextStatus: "rent",
        handedOverAt: now.toISOString(),
      }),
      createdAt: now,
    });
  });

  void notifyOrderLifecycleEvent({
    orderId: input.orderId,
    event: "unit_handed_over",
    actorName: input.actorName,
  });
}

export async function payAndHandoverProcess(input: {
  orderId: number;
  paymentMethodId: number;
  paymentType: "dp" | "settlement";
  amount: number;
  referenceNumber?: string | null;
  notes?: string | null;
  actorName: string;
}): Promise<{ newStatusCode: string; paidAmount: number }> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("Nominal pembayaran harus lebih dari 0.");
  }

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for("update");

    const order = await tx.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { status: true },
    });

    if (!order) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    if (order.status.code !== "pending" && order.status.code !== "paid") {
      throw new Error(
        `Bayar & Serahkan hanya tersedia saat status Menunggu Bayar atau Siap Ambil.`
      );
    }

    const now = new Date();
    const [insertedPayment] = await tx
      .insert(payments)
      .values({
        orderId: order.id,
        paymentMethodId: input.paymentMethodId,
        paymentType: input.paymentType,
        amount: input.amount,
        referenceNumber: input.referenceNumber ?? null,
        notes: input.notes ?? null,
        paidAt: now,
        createdAt: now,
      })
      .$returningId();

    const finCat = await getFinancialCategoryByCode(tx, "rental_income");

    await tx.insert(financialTransactions).values({
      branchId: order.branchId,
      categoryId: finCat.id,
      orderId: order.id,
      paymentId: insertedPayment.id,
      direction: finCat.direction,
      amount: input.amount,
      description: `${finCat.name} (${order.bookingCode})`,
      transactionDate: now,
      createdAt: now,
    });

    const nextPaidAmount = order.paidAmount + input.amount;
    const rentStatus = await getStatusByCode(tx, "rent");

    await tx
      .update(orders)
      .set({
        paidAmount: nextPaidAmount,
        statusId: rentStatus.id,
        handedOverAt: now,
        notes: input.notes ?? order.notes,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderHistories).values({
      orderId: order.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "pay_and_handover",
      diffJson: JSON.stringify({
        paymentType: input.paymentType,
        amount: input.amount,
        previousStatus: order.status.code,
        nextStatus: "rent",
        paidAmount: nextPaidAmount,
        handedOverAt: now.toISOString(),
      }),
      createdAt: now,
    });

    return { newStatusCode: "rent", paidAmount: nextPaidAmount };
  });

  void notifyOrderLifecycleEvent({
    orderId: input.orderId,
    event: "unit_handed_over",
    amount: input.amount,
    actorName: input.actorName,
  });

  return result;
}

export async function completeReturnProcess(input: {
  orderId: number;
  returnedAt: Date;
  manualPenaltyAmount?: number | null;
  notes?: string | null;
  actorName: string;
}): Promise<{ penaltyAmount: number; totalAmount: number }> {
  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .for("update");

    const order = await tx.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { status: true },
    });

    if (!order) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    if (order.status.code !== "rent" && order.status.code !== "paid") {
      throw new Error(
        `Pengembalian hanya valid untuk status 'paid' atau 'rent' (saat ini: ${order.status.code}).`
      );
    }

    let penaltyAmount = order.penaltyAmount;
    if (
      input.manualPenaltyAmount !== undefined &&
      input.manualPenaltyAmount !== null
    ) {
      if (!Number.isInteger(input.manualPenaltyAmount) || input.manualPenaltyAmount < 0) {
        throw new Error("Nominal denda manual tidak valid.");
      }
      penaltyAmount = input.manualPenaltyAmount;
    } else {
      const [toleranceMinutes, feePerHour] = await Promise.all([
        getRequiredNumberSetting(
          tx,
          "late_tolerance_minutes",
          "Toleransi Keterlambatan"
        ),
        getRequiredNumberSetting(
          tx,
          "late_fee_per_hour",
          "Denda Keterlambatan per Jam"
        ),
      ]);
      const calculated = computeLatePenalty({
        scheduledEndAt: order.endAt,
        returnedAt: input.returnedAt,
        toleranceMinutes,
        feePerHour,
      });
      penaltyAmount = calculated.penaltyAmount;
    }

    const totalAmount = Math.max(
      0,
      order.subtotalAmount -
        order.discountAmount +
        penaltyAmount +
        order.extraFeeAmount
    );
    const completedStatus = await getStatusByCode(tx, "completed");
    const now = new Date();

    await tx
      .update(orders)
      .set({
        statusId: completedStatus.id,
        returnedAt: input.returnedAt,
        penaltyAmount,
        totalAmount,
        notes: input.notes ?? order.notes,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderHistories).values({
      orderId: order.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "complete_return",
      diffJson: JSON.stringify({
        previousStatus: order.status.code,
        nextStatus: "completed",
        returnedAt: input.returnedAt.toISOString(),
        penaltyAmount,
        totalAmount,
      }),
      createdAt: now,
    });

    return { penaltyAmount, totalAmount };
  });

  void notifyOrderLifecycleEvent({
    orderId: input.orderId,
    event: "order_completed",
    penaltyAmount: result.penaltyAmount,
    actorName: input.actorName,
  });

  return result;
}

export async function cancelOrderProcess(input: {
  orderId: number;
  reason: string;
  actorName: string;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { status: true },
    });

    if (!order) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    if (order.status.code === "completed" || order.status.code === "cancel") {
      throw new Error(
        `Transaksi berstatus '${order.status.code}' tidak dapat dibatalkan.`
      );
    }

    const cancelStatus = await getStatusByCode(tx, "cancel");
    const now = new Date();

    const [usage] = await tx
      .select()
      .from(promoUsages)
      .where(eq(promoUsages.orderId, order.id))
      .limit(1);

    if (usage) {
      await tx
        .update(promos)
        .set({ usageCount: sql`greatest(${promos.usageCount} - 1, 0)` })
        .where(eq(promos.id, usage.promoId));
    }

    await tx
      .update(orders)
      .set({
        statusId: cancelStatus.id,
        notes: order.notes
          ? `${order.notes}\nAlasan batal: ${input.reason}`
          : `Alasan batal: ${input.reason}`,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderHistories).values({
      orderId: order.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "cancel_order",
      diffJson: JSON.stringify({
        previousStatus: order.status.code,
        nextStatus: "cancel",
        reason: input.reason,
      }),
      createdAt: now,
    });
  });

  void notifyOrderLifecycleEvent({
    orderId: input.orderId,
    event: "order_cancelled",
    reason: input.reason,
    actorName: input.actorName,
  });
}

export async function reopenOrderProcess(input: {
  orderId: number;
  reason?: string | null;
  actorName: string;
}): Promise<{ newStatusCode: string; newStatusLabel: string }> {
  const result = await db.transaction(async (tx) => {
    const order = await tx.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { status: true, items: true },
    });

    if (!order) {
      throw new Error("Transaksi tidak ditemukan.");
    }
    if (order.status.code !== "cancel") {
      throw new Error(
        `Transaksi ${order.bookingCode} sudah berstatus '${order.status.label}', tidak perlu diaktifkan kembali.`
      );
    }

    const unitIds = order.items.map((item) => item.unitId);
    if (unitIds.length > 0) {
      const busyIds = await findBusyUnitIds(tx, {
        unitIds,
        startAt: order.startAt,
        endAt: order.endAt,
      });
      if (busyIds.size > 0) {
        throw new Error(
          `Unit pada pesanan ${order.bookingCode} sudah terisi di jadwal tersebut. Silakan pilih jadwal atau unit lain.`
        );
      }
    }

    const nextCode =
      order.paidAmount > 0 && order.paidAmount >= order.totalAmount
        ? "paid"
        : "pending";
    const nextStatus = await getStatusByCode(tx, nextCode);
    const now = new Date();

    const [usage] = await tx
      .select()
      .from(promoUsages)
      .where(eq(promoUsages.orderId, order.id))
      .limit(1);

    if (usage) {
      await tx
        .update(promos)
        .set({ usageCount: sql`${promos.usageCount} + 1` })
        .where(eq(promos.id, usage.promoId));
    }

    const noteLine = input.reason?.trim()
      ? `Diaktifkan kembali: ${input.reason.trim()}`
      : "Diaktifkan kembali (batal cancel)";

    await tx
      .update(orders)
      .set({
        statusId: nextStatus.id,
        notes: order.notes ? `${order.notes}\n${noteLine}` : noteLine,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderHistories).values({
      orderId: order.id,
      actorType: "admin",
      actorName: input.actorName,
      action: "reopen_order",
      diffJson: JSON.stringify({
        previousStatus: order.status.code,
        nextStatus: nextStatus.code,
        reason: input.reason ?? null,
      }),
      createdAt: now,
    });

    return {
      newStatusCode: nextStatus.code,
      newStatusLabel: nextStatus.label,
    };
  });

  void notifyOrderLifecycleEvent({
    orderId: input.orderId,
    event: "order_reopened",
    actorName: input.actorName,
  });

  return result;
}
