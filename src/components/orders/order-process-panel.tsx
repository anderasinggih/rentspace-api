"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import type { OrderRowDto, PaymentMethodDto } from "./types";

interface OrderProcessPanelProps {
  order: OrderRowDto;
  initialTab?: ProcessTab;
  paymentMethods: PaymentMethodDto[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "error", text: string) => void;
  onEditOrder?: (order: OrderRowDto) => void;
  onClose?: () => void;
}

type ProcessTab = "payment" | "handover" | "return" | "history";

const STATUS_TEXT_CLASS: Record<string, string> = {
  pending: "text-amber-600 dark:text-amber-400",
  paid: "text-[#007aff] dark:text-[#0a84ff]",
  rent: "text-emerald-600 dark:text-emerald-400",
  completed: "text-zinc-500 dark:text-zinc-400",
  cancel: "text-red-600 dark:text-red-400",
};

function toNowInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function defaultTabForStatus(statusCode: string): ProcessTab {
  if (statusCode === "pending") {
    return "payment";
  }
  if (statusCode === "paid") {
    return "handover";
  }
  if (statusCode === "rent") {
    return "return";
  }
  return "history";
}

export function OrderProcessPanel({
  order,
  initialTab,
  paymentMethods,
  onRefresh,
  onNotify,
  onEditOrder,
  onClose,
}: OrderProcessPanelProps) {
  const statusCode = order.status.code;
  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const halfTotal = Math.ceil(order.totalAmount / 2);

  const [activeTab, setActiveTab] = useState<ProcessTab>(
    () => initialTab ?? defaultTabForStatus(statusCode)
  );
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
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const voucherSnapshot = order.promoUsages[0] ?? null;
  const canHandover = statusCode === "pending" || statusCode === "paid";
  const canReturn = statusCode === "rent" || statusCode === "paid";
  const primaryTab = defaultTabForStatus(statusCode);
  const branchTag = order.branch.code || order.branch.name;

  const secondaryTabs: Array<{ id: ProcessTab; label: string }> = [
    ...(statusCode !== "cancel"
      ? [{ id: "payment" as const, label: "Bayar" }]
      : []),
    ...(canHandover
      ? [{ id: "handover" as const, label: "Serah Terima" }]
      : []),
    ...(canReturn ? [{ id: "return" as const, label: "Kembali" }] : []),
    { id: "history" as const, label: "Riwayat & Batal" },
  ];

  const effectiveTab = secondaryTabs.some((t) => t.id === activeTab)
    ? activeTab
    : primaryTab;

  async function runProcess(
    payload: Record<string, unknown>,
    okText: string,
    nextTab?: ProcessTab
  ) {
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
      if (nextTab) {
        setActiveTab(nextTab);
      }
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
      `Pembayaran ${order.bookingCode} tercatat.`,
      statusCode === "pending" ? "handover" : undefined
    );
    setPaymentAmount("");
    setReferenceNumber("");
  }

  async function handlePayAndHandover() {
    const numericAmount = Number(paymentAmount);
    if (!Number.isInteger(numericAmount) || numericAmount <= 0) {
      onNotify("error", "Masukkan nominal pembayaran yang valid.");
      return;
    }
    const walkInType = paymentType === "dp" ? "dp" : "settlement";
    await runProcess(
      {
        action: "pay_and_handover",
        paymentMethodId: Number(paymentMethodId),
        paymentType: walkInType,
        amount: numericAmount,
        referenceNumber,
        notes: processNotes,
      },
      `Pembayaran tercatat & unit ${order.bookingCode} langsung diserahkan.`,
      "return"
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
      `Sewa ${order.bookingCode} selesai.`,
      "history"
    );
  }

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runProcess(
      {
        action: "cancel",
        reason: cancelReason,
      },
      `Transaksi ${order.bookingCode} dibatalkan.`,
      "history"
    );
    setCancelReason("");
    setShowCancelForm(false);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <p className="truncate text-base font-bold text-zinc-950 dark:text-white">
                {order.customer.fullNameKtp}
              </p>
              <span
                className={`text-xs font-semibold ${STATUS_TEXT_CLASS[statusCode] ?? "text-zinc-500"}`}
              >
                {order.status.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-bold text-zinc-800 dark:text-zinc-200">
                {branchTag}
              </span>{" "}
              · {order.bookingCode} · {order.customer.phone}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href={getOrderInvoiceHref(order.bookingCode)}
              className="inline-flex h-8 items-center rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Invoice
            </Link>
            {onEditOrder && (
              <Button
                type="button"
                onPress={() => onEditOrder(order)}
                className="h-8 cursor-pointer rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                Edit
              </Button>
            )}
            {onClose && (
              <Button
                type="button"
                onPress={onClose}
                className="h-8 cursor-pointer rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
              >
                Tutup
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs text-zinc-700 dark:text-zinc-300">
          {order.items
            .map(
              (item) => `${item.unit.unitModel.name} (${item.unit.unitCode})`
            )
            .join(", ")}{" "}
          · {formatDateTimeId(order.startAt)} – {formatDateTimeId(order.endAt)}
        </p>

        <div className="flex flex-wrap items-baseline justify-between gap-2 pt-0.5">
          <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            Total {formatRupiah(order.totalAmount)}
            {voucherSnapshot ? ` (${voucherSnapshot.promoCodeSnapshot})` : ""} ·
            Dibayar {formatRupiah(order.paidAmount)}
          </span>
          <div className="flex items-center gap-3">
            {order.agreement && (
              <a
                href={`/api/orders/${order.id}/agreement`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                TTD PDF
              </a>
            )}
            <span
              className={
                remaining > 0
                  ? "text-sm font-bold tabular-nums text-amber-600 dark:text-amber-400"
                  : "text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
              }
            >
              {remaining > 0 ? `Sisa ${formatRupiah(remaining)}` : "Lunas"}
            </span>
          </div>
        </div>
      </div>

      {effectiveTab === "payment" && (
        <form onSubmit={handlePaymentSubmit} className="space-y-3">
          <p className="text-xs font-semibold text-zinc-950 dark:text-white">
            Terima Pembayaran
          </p>

          {remaining > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPaymentType("settlement");
                  setPaymentAmount(String(remaining));
                }}
                className="cursor-pointer rounded-xl bg-emerald-600/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-400"
              >
                Lunas Penuh ({formatRupiah(remaining)})
              </button>
              {order.paidAmount === 0 && halfTotal < remaining && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentType("dp");
                    setPaymentAmount(String(halfTotal));
                  }}
                  className="cursor-pointer rounded-xl bg-zinc-200/85 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  DP 50% ({formatRupiah(halfTotal)})
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <select
              required
              value={paymentMethodId}
              onChange={(event) => setPaymentMethodId(event.target.value)}
              className="h-9 rounded-xl bg-zinc-200/75 px-3 text-xs font-medium text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
              className="h-9 rounded-xl bg-zinc-200/75 px-3 text-xs font-medium text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="settlement">Pelunasan</option>
              <option value="dp">DP</option>
              <option value="penalty">Bayar Denda</option>
              <option value="refund">Refund</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="number"
              min={1}
              required
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
              placeholder="Nominal (Rp)"
              className="h-9 rounded-xl bg-zinc-200/75 px-3 text-xs tabular-nums text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            />
            <input
              type="text"
              value={referenceNumber}
              onChange={(event) => setReferenceNumber(event.target.value)}
              placeholder="No referensi (opsional)"
              className="h-9 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {canHandover &&
              (paymentType === "settlement" || paymentType === "dp") && (
                <Button
                  type="button"
                  isDisabled={
                    submitting ||
                    paymentMethods.length === 0 ||
                    !paymentAmount
                  }
                  onPress={() => void handlePayAndHandover()}
                  className="w-full cursor-pointer rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50"
                >
                  {submitting
                    ? "Memproses..."
                    : "Bayar & Langsung Serahkan Unit"}
                </Button>
              )}

            <Button
              type="submit"
              isDisabled={submitting || paymentMethods.length === 0}
              className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {submitting ? "Memproses..." : "Catat Pembayaran Saja"}
            </Button>
          </div>
        </form>
      )}

      {effectiveTab === "handover" && canHandover && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-zinc-950 dark:text-white">
            Serah Terima Unit
          </p>

          {!order.agreement && (
            <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Penyewa belum tanda tangan surat sewa (tetap bisa dilanjutkan).
            </p>
          )}
          {remaining > 0 && (
            <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Sisa tagihan {formatRupiah(remaining)}. Jika bayar di tempat, bisa
              pakai menu Bayar &amp; Langsung Serahkan.
            </p>
          )}

          <input
            type="text"
            value={processNotes}
            onChange={(event) => setProcessNotes(event.target.value)}
            placeholder="Catatan serah terima (opsional)"
            className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
          />

          <Button
            type="button"
            isDisabled={submitting}
            onPress={() =>
              runProcess(
                { action: "handover", notes: processNotes },
                `Unit ${order.bookingCode} sudah diserahkan (Sedang Disewa).`,
                "return"
              )
            }
            className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {submitting ? "Memproses..." : "Serahkan Unit Sekarang"}
          </Button>
        </div>
      )}

      {effectiveTab === "return" && canReturn && (
        <form onSubmit={handleCompleteReturn} className="space-y-3">
          <p className="text-xs font-semibold text-zinc-950 dark:text-white">
            Terima Pengembalian Unit
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Waktu Kembali
              </label>
              <input
                type="datetime-local"
                required
                value={returnedAt}
                onChange={(event) => setReturnedAt(event.target.value)}
                className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Denda Manual (Kosong = Otomatis)
              </label>
              <input
                type="number"
                min={0}
                value={manualPenalty}
                onChange={(event) => setManualPenalty(event.target.value)}
                placeholder="Rp 0"
                className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs tabular-nums text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <Button
            type="submit"
            isDisabled={submitting}
            className="w-full cursor-pointer rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50"
          >
            {submitting ? "Memproses..." : "Selesaikan Sewa"}
          </Button>
        </form>
      )}

      {effectiveTab === "history" && (
        <div className="space-y-4">
          {order.payments.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-zinc-500 dark:text-zinc-400">
                Pembayaran ({order.payments.length})
              </p>
              <div className="divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {order.payments.map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <span className="truncate text-zinc-600 dark:text-zinc-300">
                      {pay.paymentMethod.name} ({pay.paymentType}) ·{" "}
                      {formatDateTimeId(pay.paidAt)}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(pay.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {order.histories.length > 0 && (
            <div className="space-y-1 text-[11px]">
              <p className="font-semibold text-zinc-500 dark:text-zinc-400">
                Riwayat Aktivitas
              </p>
              {order.histories.slice(0, 6).map((h) => (
                <p key={h.id} className="text-zinc-500 dark:text-zinc-400">
                  {formatDateTimeId(h.createdAt)} · {h.actorName} ({h.action})
                </p>
              ))}
            </div>
          )}

          {statusCode !== "cancel" && statusCode !== "completed" && (
            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              {!showCancelForm ? (
                <button
                  type="button"
                  onClick={() => setShowCancelForm(true)}
                  className="w-full cursor-pointer rounded-xl bg-red-600/12 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-600 hover:text-white dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
                >
                  Batalkan Pesanan Ini
                </button>
              ) : (
                <form onSubmit={handleCancel} className="space-y-2">
                  <input
                    type="text"
                    required
                    value={cancelReason}
                    onChange={(event) => setCancelReason(event.target.value)}
                    placeholder="Alasan pembatalan..."
                    className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onPress={() => setShowCancelForm(false)}
                      className="cursor-pointer rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                    >
                      Batal
                    </Button>
                    <Button
                      type="submit"
                      isDisabled={submitting}
                      className="cursor-pointer rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white data-[disabled]:opacity-50"
                    >
                      Konfirmasi Batalkan
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {secondaryTabs.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          {secondaryTabs.map((tab) => {
            const active = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={
                  active
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg bg-zinc-200/80 px-3 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
