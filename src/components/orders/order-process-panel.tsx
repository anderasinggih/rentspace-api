"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { OrderInspectionSection } from "./order-inspection-section";
import {
  ORDER_STATUS_TONE,
  type OrderRowDto,
  type PaymentMethodDto,
} from "./types";

interface OrderProcessPanelProps {
  order: OrderRowDto;
  paymentMethods: PaymentMethodDto[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "error", text: string) => void;
  onEditOrder?: (order: OrderRowDto) => void;
  onClose?: () => void;
}

function toNowInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function OrderProcessPanel({
  order,
  paymentMethods,
  onRefresh,
  onNotify,
  onEditOrder,
  onClose,
}: OrderProcessPanelProps) {
  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const [paymentMethodId, setPaymentMethodId] = useState<string>(
    paymentMethods[0] ? String(paymentMethods[0].id) : ""
  );
  const [paymentType, setPaymentType] = useState<
    "dp" | "settlement" | "penalty" | "refund"
  >(remaining > 0 ? "settlement" : "dp");
  const [paymentAmount, setPaymentAmount] = useState<string>(
    remaining > 0 ? String(remaining) : ""
  );
  const [referenceNumber, setReferenceNumber] = useState("");
  const [processNotes, setProcessNotes] = useState("");
  const [returnedAt, setReturnedAt] = useState<string>(toNowInput);
  const [manualPenalty, setManualPenalty] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const statusCode = order.status.code;
  const voucherSnapshot = order.promoUsages[0] ?? null;

  async function runProcess(payload: Record<string, unknown>, okText: string) {
    setSubmitting(true);
    try {
      const response = await fetch(`/api/orders/${order.id}/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        onNotify("error", data.error ?? "Gagal menjalankan proses.");
        return;
      }
      await onRefresh();
      onNotify("ok", okText);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePaymentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runProcess(
      {
        action: "validate_payment",
        paymentMethodId: Number(paymentMethodId),
        paymentType,
        amount: Number(paymentAmount),
        referenceNumber,
        notes: processNotes,
      },
      `Pembayaran ${order.bookingCode} divalidasi dan dicatat ke keuangan.`
    );
    setPaymentAmount("");
    setReferenceNumber("");
  }

  async function handleCompleteReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runProcess(
      {
        action: "complete_return",
        returnedAt,
        manualPenaltyAmount: manualPenalty ? Number(manualPenalty) : null,
        notes: processNotes,
      },
      `Pengembalian unit ${order.bookingCode} selesai diproses.`
    );
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runProcess(
      {
        action: "cancel",
        reason: cancelReason,
      },
      `Transaksi ${order.bookingCode} dibatalkan.`
    );
    setCancelReason("");
  }

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-5 dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold">
              {order.bookingCode}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${ORDER_STATUS_TONE[statusCode] ?? "border-zinc-500/30"}`}
            >
              {order.status.label}
            </span>
          </div>
          <p className="mt-1 text-sm font-medium">{order.customer.fullNameKtp}</p>
          <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
            {order.customer.phone} · {order.branch.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/orders/${order.id}/invoice`}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Invoice & QRIS
          </Link>
          {onEditOrder && (
            <Button
              type="button"
              onPress={() => onEditOrder(order)}
              className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
            >
              Edit Transaksi
            </Button>
          )}
          {onClose && (
            <Button
              type="button"
              onPress={onClose}
              className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs dark:border-zinc-700"
            >
              Tutup
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-2 text-xs">
        <p className="text-zinc-500 dark:text-zinc-400">
          Jadwal: {formatDateTimeId(order.startAt)} s/d{" "}
          {formatDateTimeId(order.endAt)}
        </p>
        <div className="rounded-xl border border-zinc-200 p-3 space-y-1 dark:border-zinc-800">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between">
              <span>
                <span className="font-mono font-semibold">
                  {item.unit.unitCode}
                </span>{" "}
                · {item.unit.unitModel.name} ({item.quantityHours} jam)
              </span>
              <span className="tabular-nums">{formatRupiah(item.subtotal)}</span>
            </div>
          ))}
          {voucherSnapshot && (
            <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
              <span>
                Voucher {voucherSnapshot.promoCodeSnapshot} (
                {voucherSnapshot.promoNameSnapshot})
              </span>
              <span className="tabular-nums">
                -{formatRupiah(voucherSnapshot.discountAmount)}
              </span>
            </div>
          )}
          {order.extraFeeAmount > 0 && (
            <div className="flex items-center justify-between">
              <span>Biaya Tambahan</span>
              <span className="tabular-nums">
                {formatRupiah(order.extraFeeAmount)}
              </span>
            </div>
          )}
          {order.penaltyAmount > 0 && (
            <div className="flex items-center justify-between text-red-600 dark:text-red-400">
              <span>Denda Keterlambatan</span>
              <span className="tabular-nums">
                {formatRupiah(order.penaltyAmount)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-zinc-200 pt-1.5 font-semibold dark:border-zinc-800">
            <span>Total Tagihan</span>
            <span className="tabular-nums">{formatRupiah(order.totalAmount)}</span>
          </div>
          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
            <span>Sudah Dibayar / Sisa</span>
            <span className="tabular-nums">
              {formatRupiah(order.paidAmount)} / {formatRupiah(remaining)}
            </span>
          </div>
        </div>
      </div>

      {statusCode !== "cancel" && (
        <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Proses Operasional
          </h3>

          <OrderInspectionSection
            orderId={order.id}
            statusCode={statusCode}
            onNotify={onNotify}
          />

          <form
            onSubmit={handlePaymentSubmit}
            className="rounded-xl border border-zinc-200 p-3.5 space-y-2.5 dark:border-zinc-800"
          >
            <p className="text-xs font-semibold">1. Validasi Pembayaran</p>
            <div className="grid grid-cols-2 gap-2">
              <select
                required
                value={paymentMethodId}
                onChange={(event) => setPaymentMethodId(event.target.value)}
                className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                {paymentMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                value={paymentType}
                onChange={(event) =>
                  setPaymentType(
                    event.target.value as
                      | "dp"
                      | "settlement"
                      | "penalty"
                      | "refund"
                  )
                }
                className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="dp">DP</option>
                <option value="settlement">Pelunasan</option>
                <option value="penalty">Bayar Denda</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                required
                value={paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
                placeholder="Nominal (Rp)"
                className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
              <input
                type="text"
                value={referenceNumber}
                onChange={(event) => setReferenceNumber(event.target.value)}
                placeholder="No referensi (opsional)"
                className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <Button
              type="submit"
              isDisabled={submitting || paymentMethods.length === 0}
              className="w-full cursor-pointer rounded-xl bg-[#007aff] px-3 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              Validasi & Catat Pembayaran
            </Button>
          </form>

          {(statusCode === "paid" || statusCode === "pending") && (
            <div className="rounded-xl border border-zinc-200 p-3.5 space-y-2.5 dark:border-zinc-800">
              <p className="text-xs font-semibold">
                2. Serah Terima Unit ke Penyewa
              </p>
              <input
                type="text"
                value={processNotes}
                onChange={(event) => setProcessNotes(event.target.value)}
                placeholder="Catatan serah terima (opsional)"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
              <Button
                type="button"
                isDisabled={submitting}
                onPress={() =>
                  runProcess(
                    { action: "handover", notes: processNotes },
                    `Unit ${order.bookingCode} berstatus Sedang Disewa (rent).`
                  )
                }
                className="w-full cursor-pointer rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
              >
                Konfirmasi Serah Terima Unit
              </Button>
            </div>
          )}

          {(statusCode === "rent" || statusCode === "paid") && (
            <form
              onSubmit={handleCompleteReturn}
              className="rounded-xl border border-zinc-200 p-3.5 space-y-2.5 dark:border-zinc-800"
            >
              <p className="text-xs font-semibold">
                3. Validasi Pengembalian Unit
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="datetime-local"
                  required
                  value={returnedAt}
                  onChange={(event) => setReturnedAt(event.target.value)}
                  className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                />
                <input
                  type="number"
                  min={0}
                  value={manualPenalty}
                  onChange={(event) => setManualPenalty(event.target.value)}
                  placeholder="Denda manual (kosong = otomatis)"
                  className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
                />
              </div>
              <Button
                type="submit"
                isDisabled={submitting}
                className="w-full cursor-pointer rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
              >
                Selesaikan Sewa & Hitung Denda
              </Button>
            </form>
          )}

          {statusCode !== "completed" && (
            <form
              onSubmit={handleCancel}
              className="rounded-xl border border-zinc-200 p-3.5 space-y-2 dark:border-zinc-800"
            >
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                Batalkan Transaksi
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder="Alasan pembatalan"
                  className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                />
                <Button
                  type="submit"
                  isDisabled={submitting}
                  className="cursor-pointer rounded-xl border border-red-300 px-3 py-2 text-xs font-medium text-red-600 dark:border-red-900 dark:text-red-400"
                >
                  Batalkan
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {order.payments.length > 0 && (
        <div className="space-y-2 border-t border-zinc-200 pt-4 text-xs dark:border-zinc-800">
          <p className="font-semibold text-zinc-500 dark:text-zinc-400">
            Riwayat Pembayaran
          </p>
          {order.payments.map((pay) => (
            <div
              key={pay.id}
              className="flex items-center justify-between text-zinc-600 dark:text-zinc-300"
            >
              <span>
                {pay.paymentMethod.name} ({pay.paymentType}) ·{" "}
                {formatDateTimeId(pay.paidAt)}
              </span>
              <span className="tabular-nums font-medium">
                {formatRupiah(pay.amount)}
              </span>
            </div>
          ))}
        </div>
      )}

      {order.histories.length > 0 && (
        <div className="space-y-1.5 border-t border-zinc-200 pt-4 text-[11px] dark:border-zinc-800">
          <p className="font-semibold text-zinc-500 dark:text-zinc-400">
            Audit Perubahan
          </p>
          {order.histories.slice(0, 5).map((h) => (
            <p key={h.id} className="text-zinc-500 dark:text-zinc-400">
              {formatDateTimeId(h.createdAt)} · {h.actorName} ({h.action})
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
