import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  crmStatuses,
  customers,
  orders,
  rentalPurposes,
  units,
  waConversations,
} from "@/db/schema";
import { formatRupiah } from "@/lib/format";
import { matchRentalPurposeCode } from "@/lib/rental-purpose";
import {
  assertNonEmpty,
  assertPhone08,
  assertPositiveInt,
  assertValidEmail,
} from "@/lib/validation";
import { getOrderInvoiceData } from "../invoice.service";
import { hydrateOrders } from "../db-hydrate.service";
import {
  cancelOrderProcess,
  reopenOrderProcess,
} from "../order-process.service";
import { createOrder, updateOrder } from "../order.service";
import { notifyOrderLifecycleEvent } from "../wa-notification.service";
import {
  findActiveBranch,
  parseScheduleRange,
  resolveConversationCustomerId,
  resolveOwnedOrder,
  type AiToolExecutionInput,
} from "./shared";

export async function handleCreateRentalBooking(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const fullNameKtp = assertNonEmpty(
    input.args.fullNameKtp,
    "Nama lengkap sesuai KTP"
  );
  const address = assertNonEmpty(input.args.address, "Alamat lengkap");
  const email = assertValidEmail(input.args.email, "Email");
  const rawPhoneArg =
    typeof input.args.phone === "string" ? input.args.phone.trim() : "";
  const phone = assertPhone08(
    rawPhoneArg.length > 0 ? rawPhoneArg : (input.senderPhone ?? ""),
    "Nomor telepon"
  );
  const branch = await findActiveBranch(String(input.args.branchQuery ?? ""));
  const unitCode = assertNonEmpty(
    input.args.unitCode,
    "Kode unit"
  ).toUpperCase();
  const { startAt, endAt } = parseScheduleRange(
    String(input.args.startAtIso ?? ""),
    input.args.durationHours
  );

  const [unit] = await db
    .select()
    .from(units)
    .where(eq(units.unitCode, unitCode))
    .limit(1);

  if (!unit) {
    return {
      ok: false,
      error: `Kode unit "${unitCode}" tidak ditemukan.`,
    };
  }

  const now = new Date();
  let [customer] = await db
    .select()
    .from(customers)
    .where(eq(customers.phone, phone))
    .limit(1);

  if (!customer) {
    const [createdCustomer] = await db
      .insert(customers)
      .values({
        fullNameKtp,
        address,
        email,
        phone,
        notes: "Terdaftar otomatis melalui WhatsApp AI",
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    const [loaded] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, createdCustomer.id))
      .limit(1);
    customer = loaded;
  } else {
    await db
      .update(customers)
      .set({
        fullNameKtp,
        address,
        email,
        updatedAt: now,
      })
      .where(eq(customers.id, customer.id));
  }

  if (!customer) {
    throw new Error("Gagal menyimpan data penyewa.");
  }

  const [statusRow] = await db
    .select({
      label: crmStatuses.label,
      blocksBooking: crmStatuses.blocksBooking,
    })
    .from(crmStatuses)
    .where(eq(crmStatuses.code, customer.status))
    .limit(1);

  if (statusRow?.blocksBooking) {
    return {
      ok: false,
      error: `Akun penyewa berstatus ${statusRow.label} sehingga dibatasi untuk booking otomatis. Silakan hubungi Admin secara langsung.`,
    };
  }

  if (input.conversationId) {
    await db
      .update(waConversations)
      .set({
        customerId: customer.id,
        branchId: branch.id,
        updatedAt: now,
      })
      .where(eq(waConversations.id, input.conversationId));
  }

  const promoCode =
    typeof input.args.promoCode === "string" &&
    input.args.promoCode.trim().length > 0
      ? input.args.promoCode.trim().toUpperCase()
      : null;

  const payOnPickup = input.args.payOnPickup === true;
  const rawNotes =
    typeof input.args.notes === "string" ? input.args.notes.trim() : "";
  const finalNotes = payOnPickup
    ? rawNotes
      ? `${rawNotes} · Bayar saat pengambilan unit`
      : "Bayar saat pengambilan unit"
    : rawNotes || null;

  const activePurposes = await db
    .select({
      code: rentalPurposes.code,
      label: rentalPurposes.label,
      isActive: rentalPurposes.isActive,
    })
    .from(rentalPurposes)
    .where(eq(rentalPurposes.isActive, true));

  const rawPurpose =
    typeof input.args.rentalPurposeCode === "string"
      ? input.args.rentalPurposeCode
      : null;
  const matchedPurposeCode = matchRentalPurposeCode(rawPurpose, activePurposes);
  const rentalPurposeDetail =
    typeof input.args.rentalPurposeDetail === "string" &&
    input.args.rentalPurposeDetail.trim().length > 0
      ? input.args.rentalPurposeDetail.trim().slice(0, 200)
      : null;

  const created = await createOrder({
    customerId: customer.id,
    branchId: branch.id,
    unitIds: [unit.id],
    startAt,
    endAt,
    source: "whatsapp",
    promoCode,
    rentalPurposeCode: matchedPurposeCode,
    rentalPurposeDetail,
    notes: finalNotes,
    actorType: "ai",
    actorName: "Gemini AI WhatsApp",
  });

  if (input.onOrderCreated) {
    input.onOrderCreated(created.id);
  }

  const invoice = await getOrderInvoiceData(created.id, input.requestOrigin);
  const defaultQris = payOnPickup
    ? null
    : (invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
      null);

  if (defaultQris && input.onQrisAttachment) {
    input.onQrisAttachment({
      orderId: created.id,
      imageDataUrl: defaultQris.dataUrl,
      caption: `QRIS Dinamis ${invoice.order.bookingCode} (${defaultQris.label}) - ${formatRupiah(defaultQris.amount)} (${defaultQris.merchantName})`,
    });
  }

  return {
    ok: true,
    orderId: created.id,
    bookingCode: created.bookingCode,
    totalAmount: invoice.order.totalAmount,
    totalFormatted: formatRupiah(invoice.order.totalAmount),
    payOnPickup,
    hasDynamicQris: Boolean(defaultQris),
    qrisStatusMessage: payOnPickup
      ? "Penyewa memilih bayar saat pengambilan unit. QRIS tidak dikirim otomatis; jangan panggil send_order_qris kecuali penyewa minta."
      : defaultQris
        ? "Gambar QRIS Dinamis sudah otomatis ikut terkirim setelah balasan ini. JANGAN memanggil send_order_qris lagi kecuali pelanggan secara khusus meminta nominal DP saja."
        : (invoice.qrisError ?? "QRIS Statis belum diupload admin."),
    activePaymentMethods: invoice.activePaymentMethods.map(
      (m) => `${m.name}: ${m.accountInfo}`
    ),
    publicInvoiceUrl: invoice.publicUrl,
    waInvoiceText: invoice.waInvoiceText,
  };
}

export async function handleSendOrderQris(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const rawCode =
    typeof input.args.bookingCode === "string"
      ? input.args.bookingCode.trim().toUpperCase()
      : "";
  const paymentMode = input.args.paymentMode === "dp" ? "dp" : "full";
  const conversationCustomerId = await resolveConversationCustomerId(
    input.conversationId
  );

  let targetOrderId: number | null = null;

  if (rawCode) {
    const [matched] = await db
      .select({ id: orders.id, customerId: orders.customerId })
      .from(orders)
      .where(eq(orders.bookingCode, rawCode))
      .limit(1);

    if (
      matched &&
      input.conversationId &&
      matched.customerId !== conversationCustomerId
    ) {
      return {
        ok: false,
        error:
          "Pesanan tersebut bukan milik nomor WhatsApp ini. Demi keamanan, setiap nomor hanya dapat mengakses pesanannya sendiri.",
      };
    }
    targetOrderId = matched?.id ?? null;
  } else if (conversationCustomerId) {
    const [latestOrder] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.customerId, conversationCustomerId))
      .orderBy(desc(orders.id))
      .limit(1);
    targetOrderId = latestOrder?.id ?? null;
  }

  if (!targetOrderId) {
    return {
      ok: false,
      error:
        "Belum ada pesanan atas nomor WhatsApp ini. Pastikan pesanan dibuat dari nomor ini terlebih dahulu.",
    };
  }

  const invoice = await getOrderInvoiceData(targetOrderId, input.requestOrigin);
  if (invoice.order.remainingAmount <= 0) {
    return {
      ok: true,
      bookingCode: invoice.order.bookingCode,
      alreadyPaid: true,
      message: `Order ${invoice.order.bookingCode} sudah lunas.`,
    };
  }

  const selectedQris =
    paymentMode === "dp"
      ? invoice.qrisOptions[0] ?? null
      : invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ??
        null;

  if (!selectedQris) {
    return {
      ok: false,
      bookingCode: invoice.order.bookingCode,
      remainingFormatted: formatRupiah(invoice.order.remainingAmount),
      error:
        invoice.qrisError ??
        "QRIS Statis belum diupload admin di Pengaturan Pembayaran.",
      activePaymentMethods: invoice.activePaymentMethods.map(
        (m) => `${m.name}: ${m.accountInfo}`
      ),
    };
  }

  if (input.onQrisAttachment) {
    input.onQrisAttachment({
      orderId: targetOrderId,
      imageDataUrl: selectedQris.dataUrl,
      caption: `QRIS Dinamis ${invoice.order.bookingCode} (${selectedQris.label}) - ${formatRupiah(selectedQris.amount)} (${selectedQris.merchantName})`,
    });
  }

  return {
    ok: true,
    bookingCode: invoice.order.bookingCode,
    paymentLabel: selectedQris.label,
    amountFormatted: formatRupiah(selectedQris.amount),
    merchantName: selectedQris.merchantName,
    publicInvoiceUrl: invoice.publicUrl,
    qrisSent: true,
  };
}

export async function handleRescheduleMyBooking(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const targetOrder = await resolveOwnedOrder({
    bookingCode:
      typeof input.args.bookingCode === "string"
        ? input.args.bookingCode
        : undefined,
    conversationId: input.conversationId,
  });

  if (!targetOrder) {
    return {
      ok: false,
      error: "Belum ada pesanan aktif yang dapat diubah jadwalnya.",
    };
  }
  if (
    targetOrder.status.code !== "pending" &&
    targetOrder.status.code !== "paid"
  ) {
    return {
      ok: false,
      error: `Pesanan ${targetOrder.bookingCode} berstatus ${targetOrder.status.label} sehingga jadwal tidak dapat diubah otomatis. Silakan hubungi Admin.`,
    };
  }

  const { startAt, endAt } = parseScheduleRange(
    String(input.args.newStartAtIso ?? ""),
    input.args.newDurationHours
  );

  let unitIds = targetOrder.items.map((item) => item.unitId);
  const newUnitCode =
    typeof input.args.newUnitCode === "string"
      ? input.args.newUnitCode.trim().toUpperCase()
      : "";
  if (newUnitCode) {
    const [matchedUnit] = await db
      .select({ id: units.id })
      .from(units)
      .where(eq(units.unitCode, newUnitCode))
      .limit(1);
    if (!matchedUnit) {
      return {
        ok: false,
        error: `Kode unit "${newUnitCode}" tidak ditemukan.`,
      };
    }
    unitIds = [matchedUnit.id];
  }

  await updateOrder({
    orderId: targetOrder.id,
    customerId: targetOrder.customerId,
    branchId: targetOrder.branchId,
    unitIds,
    startAt,
    endAt,
    promoAction: "keep",
    extraFeeAmount: targetOrder.extraFeeAmount,
    penaltyAmount: targetOrder.penaltyAmount,
    notes: targetOrder.notes,
    actorName: "Gemini AI WhatsApp",
  });

  void notifyOrderLifecycleEvent({
    orderId: targetOrder.id,
    event: "order_rescheduled",
    actorName: "Gemini AI WhatsApp",
  });

  const invoice = await getOrderInvoiceData(
    targetOrder.id,
    input.requestOrigin
  );

  return {
    ok: true,
    bookingCode: invoice.order.bookingCode,
    statusLabel: invoice.order.status.label,
    totalFormatted: formatRupiah(invoice.order.totalAmount),
    remainingFormatted: formatRupiah(invoice.order.remainingAmount),
    publicInvoiceUrl: invoice.publicUrl,
    waInvoiceText: invoice.waInvoiceText,
  };
}

export async function handleCancelMyBooking(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  if (input.args.confirmedByCustomer !== true) {
    return {
      ok: false,
      error:
        "Konfirmasi pelanggan diperlukan terlebih dahulu sebelum membatalkan pesanan.",
    };
  }

  const reason = assertNonEmpty(input.args.reason, "Alasan pembatalan");
  const targetOrder = await resolveOwnedOrder({
    bookingCode:
      typeof input.args.bookingCode === "string"
        ? input.args.bookingCode
        : undefined,
    conversationId: input.conversationId,
  });

  if (!targetOrder) {
    return {
      ok: false,
      error: "Belum ada pesanan aktif atas nomor WhatsApp ini.",
    };
  }

  if (targetOrder.status.code === "cancel") {
    return {
      ok: true,
      bookingCode: targetOrder.bookingCode,
      alreadyCancelled: true,
      message: `Pesanan ${targetOrder.bookingCode} sudah berstatus Dibatalkan.`,
    };
  }

  if (targetOrder.status.code !== "pending") {
    return {
      ok: false,
      needsAdminForRefund: true,
      bookingCode: targetOrder.bookingCode,
      statusLabel: targetOrder.status.label,
      error: `Pesanan ${targetOrder.bookingCode} sudah berstatus ${targetOrder.status.label} sehingga pembatalan/refund perlu diproses langsung oleh Admin.`,
    };
  }

  await cancelOrderProcess({
    orderId: targetOrder.id,
    reason,
    actorName: "Gemini AI WhatsApp",
  });

  const invoice = await getOrderInvoiceData(
    targetOrder.id,
    input.requestOrigin
  );

  return {
    ok: true,
    bookingCode: targetOrder.bookingCode,
    statusLabel: "Dibatalkan",
    reason,
    publicInvoiceUrl: invoice.publicUrl,
  };
}

export async function handleReopenMyBooking(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const conversationCustomerId = await resolveConversationCustomerId(
    input.conversationId
  );
  const rawCode =
    typeof input.args.bookingCode === "string"
      ? input.args.bookingCode.trim().toUpperCase()
      : "";

  let targetOrder:
    | (typeof orders.$inferSelect & {
        status: { code: string; label: string };
      })
    | null = null;

  if (rawCode) {
    const [matched] = await db
      .select()
      .from(orders)
      .where(eq(orders.bookingCode, rawCode))
      .limit(1)
      .then(hydrateOrders);
    if (
      matched &&
      input.conversationId &&
      matched.customerId !== conversationCustomerId
    ) {
      return {
        ok: false,
        error:
          "Pesanan tersebut bukan milik nomor WhatsApp ini. Setiap nomor hanya dapat mengakses pesanannya sendiri.",
      };
    }
    targetOrder = matched ?? null;
  } else if (conversationCustomerId) {
    const recentOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.customerId, conversationCustomerId))
      .orderBy(desc(orders.id))
      .limit(5)
      .then(hydrateOrders);
    targetOrder =
      recentOrders.find((ord) => ord.status.code === "cancel") ?? null;
  }

  if (!targetOrder) {
    return {
      ok: false,
      error:
        "Tidak ditemukan pesanan yang dibatalkan atas nomor WhatsApp ini.",
    };
  }

  if (targetOrder.status.code !== "cancel") {
    const invoice = await getOrderInvoiceData(
      targetOrder.id,
      input.requestOrigin
    );
    return {
      ok: true,
      alreadyActive: true,
      bookingCode: targetOrder.bookingCode,
      statusLabel: targetOrder.status.label,
      totalFormatted: formatRupiah(invoice.order.totalAmount),
      remainingFormatted: formatRupiah(invoice.order.remainingAmount),
      publicInvoiceUrl: invoice.publicUrl,
    };
  }

  const reopened = await reopenOrderProcess({
    orderId: targetOrder.id,
    reason: typeof input.args.reason === "string" ? input.args.reason : null,
    actorName: "Gemini AI WhatsApp",
  });

  const invoice = await getOrderInvoiceData(
    targetOrder.id,
    input.requestOrigin
  );
  const defaultQris =
    invoice.order.remainingAmount > 0
      ? invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ?? null
      : null;

  if (defaultQris && input.onQrisAttachment) {
    input.onQrisAttachment({
      orderId: targetOrder.id,
      imageDataUrl: defaultQris.dataUrl,
      caption: `QRIS Dinamis ${invoice.order.bookingCode} (${defaultQris.label}) - ${formatRupiah(defaultQris.amount)} (${defaultQris.merchantName})`,
    });
  }

  return {
    ok: true,
    reopened: true,
    bookingCode: invoice.order.bookingCode,
    statusLabel: reopened.newStatusLabel,
    totalFormatted: formatRupiah(invoice.order.totalAmount),
    remainingFormatted: formatRupiah(invoice.order.remainingAmount),
    hasDynamicQris: Boolean(defaultQris),
    qrisStatusMessage: defaultQris
      ? "Gambar QRIS Dinamis sudah otomatis ikut terkirim setelah balasan ini. JANGAN memanggil send_order_qris lagi kecuali pelanggan secara khusus meminta nominal DP saja."
      : null,
    publicInvoiceUrl: invoice.publicUrl,
    waInvoiceText: invoice.waInvoiceText,
  };
}

export async function handleExtendMyBooking(
  input: AiToolExecutionInput
): Promise<Record<string, unknown>> {
  const targetOrder = await resolveOwnedOrder({
    bookingCode:
      typeof input.args.bookingCode === "string"
        ? input.args.bookingCode
        : undefined,
    conversationId: input.conversationId,
  });

  if (!targetOrder) {
    return {
      ok: false,
      error:
        "Tidak ditemukan pesanan aktif yang bisa diperpanjang untuk nomor WhatsApp ini.",
    };
  }

  if (
    targetOrder.status.code !== "pending" &&
    targetOrder.status.code !== "paid" &&
    targetOrder.status.code !== "rent"
  ) {
    return {
      ok: false,
      error: `Pesanan ${targetOrder.bookingCode} berstatus ${targetOrder.status.label} sehingga tidak dapat diperpanjang.`,
    };
  }

  const extraHours = assertPositiveInt(
    input.args.extraHours,
    "Tambahan jam sewa"
  );
  const previousTotal = targetOrder.totalAmount;
  const newEndAt = new Date(
    targetOrder.endAt.getTime() + extraHours * 3_600_000
  );

  await updateOrder({
    orderId: targetOrder.id,
    customerId: targetOrder.customerId,
    branchId: targetOrder.branchId,
    unitIds: targetOrder.items.map((item) => item.unitId),
    startAt: targetOrder.startAt,
    endAt: newEndAt,
    promoAction: "keep",
    extraFeeAmount: targetOrder.extraFeeAmount,
    penaltyAmount: targetOrder.penaltyAmount,
    notes: targetOrder.notes,
    actorName: "Gemini AI (Perpanjang Sewa)",
  });

  void notifyOrderLifecycleEvent({
    orderId: targetOrder.id,
    event: "order_rescheduled",
    actorName: "Gemini AI (Perpanjang Sewa)",
  });

  const invoice = await getOrderInvoiceData(
    targetOrder.id,
    input.requestOrigin
  );
  const additionalCost = Math.max(0, invoice.order.totalAmount - previousTotal);
  const payOnPickup = input.args.payOnPickup === true;
  const defaultQris =
    !payOnPickup && invoice.order.remainingAmount > 0
      ? invoice.qrisOptions[Math.max(0, invoice.qrisOptions.length - 1)] ?? null
      : null;

  if (defaultQris && input.onQrisAttachment) {
    input.onQrisAttachment({
      orderId: targetOrder.id,
      imageDataUrl: defaultQris.dataUrl,
      caption: `QRIS Dinamis ${invoice.order.bookingCode} (Perpanjang +${extraHours} jam) - ${formatRupiah(defaultQris.amount)} (${defaultQris.merchantName})`,
    });
  }

  return {
    ok: true,
    bookingCode: invoice.order.bookingCode,
    extraHours,
    newEndAtIso: newEndAt.toISOString(),
    previousTotalFormatted: formatRupiah(previousTotal),
    newTotalFormatted: formatRupiah(invoice.order.totalAmount),
    additionalCostFormatted: formatRupiah(additionalCost),
    remainingFormatted: formatRupiah(invoice.order.remainingAmount),
    hasDynamicQris: Boolean(defaultQris),
    qrisStatusMessage: defaultQris
      ? "QRIS Dinamis selisih perpanjangan sudah otomatis ikut terkirim. Jangan panggil send_order_qris lagi."
      : "Tidak ada QRIS tambahan yang dikirim.",
    publicInvoiceUrl: invoice.publicUrl,
  };
}
