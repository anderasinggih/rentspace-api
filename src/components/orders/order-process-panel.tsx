"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import { OrderInspectionSection } from "./order-inspection-section";
import {
  ORDER_STATUS_TONE,
  type OrderRowDto,
  type PaymentMethodDto,
} from "./types";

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
  const [hoImeiChecked, setHoImeiChecked] = useState(false);
  const [hoAccessoriesChecked, setHoAccessoriesChecked] = useState(false);
  const [hoCollateralChecked, setHoCollateralChecked] = useState(false);
  const [retIcloudOffChecked, setRetIcloudOffChecked] = useState(false);
  const [retPhysicalOkChecked, setRetPhysicalOkChecked] = useState(false);
  const [retCollateralReturnedChecked, setRetCollateralReturnedChecked] =
    useState(false);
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

  const availableTabs: Array<{ id: ProcessTab; label: string }> = [
    ...(statusCode !== "cancel"
      ? [{ id: "payment" as const, label: "Bayar" }]
      : []),
    ...(canHandover ? [{ id: "handover" as const, label: "Serah Terima" }] : []),
    ...(canReturn ? [{ id: "return" as const, label: "Kembali" }] : []),
    { id: "history" as const, label: "Riwayat" },
  ];

  const effectiveTab = availableTabs.some((t) => t.id === activeTab)
    ? activeTab
    : (availableTabs[0]?.id ?? "history");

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

  async function handleCompleteReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!retIcloudOffChecked) {
      onNotify(
        "error",
        "Wajib centang verifikasi iCloud Sign-Out & Find My iPhone OFF sebelum menyelesaikan sewa."
      );
      return;
    }
    const checklistParts = [
      "iCloud & Find My OFF",
      ...(retPhysicalOkChecked ? ["Fisik & baterai aman"] : []),
      ...(retCollateralReturnedChecked ? ["Jaminan dikembalikan"] : []),
    ];
    const combinedNotes = [
      `[Checklist Kembali: ${checklistParts.join(", ")}]`,
      processNotes.trim(),
    ]
      .filter(Boolean)
      .join(" ");

    await runProcess(
      {
        action: "complete_return",
        returnedAt,
        manualPenaltyAmount: manualPenalty ? Number(manualPenalty) : null,
        notes: combinedNotes,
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
      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-[#f5f5f7] p-3.5 dark:border-zinc-800 dark:bg-black">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-semibold">
                {order.bookingCode}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${ORDER_STATUS_TONE[statusCode] ?? "border-zinc-500/30"}`}
              >
                {order.status.label}
              </span>
              {order.agreement ? (
                <a
                  href={`/api/orders/${order.id}/agreement`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                >
                  TTD Sah (PDF)
                </a>
              ) : (
                statusCode !== "cancel" && (
                  <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    Belum TTD
                  </span>
                )
              )}
            </div>
            <p className="mt-1 truncate text-sm font-semibold">
              {order.customer.fullNameKtp}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {order.customer.phone} · {order.branch.name}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href={getOrderInvoiceHref(order.bookingCode)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-200"
            >
              Invoice
            </Link>
            {onEditOrder && (
              <Button
                type="button"
                onPress={() => onEditOrder(order)}
                className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] font-medium dark:border-zinc-700 dark:bg-[#1c1c1e]"
              >
                Edit
              </Button>
            )}
            {onClose && (
              <Button
                type="button"
                onPress={onClose}
                className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-[11px] dark:border-zinc-700 dark:bg-[#1c1c1e]"
              >
                Tutup
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-1 border-t border-zinc-200 pt-2.5 text-xs dark:border-zinc-800">
          <p className="text-zinc-700 dark:text-zinc-200">
            {order.items
              .map(
                (item) =>
                  `${item.unit.unitModel.name} (${item.unit.unitCode})`
              )
              .join(", ")}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {formatDateTimeId(order.startAt)} — {formatDateTimeId(order.endAt)}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Total {formatRupiah(order.totalAmount)}
              {voucherSnapshot ? ` (${voucherSnapshot.promoCodeSnapshot})` : ""}
              {" · "}Dibayar {formatRupiah(order.paidAmount)}
            </span>
            <span
              className={
                remaining > 0
                  ? "text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400"
                  : "text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
              }
            >
              {remaining > 0 ? `Sisa ${formatRupiah(remaining)}` : "Lunas"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex gap-1 rounded-xl bg-[#f5f5f7] p-1 dark:bg-black">
        {availableTabs.map((tab) => {
          const active = effectiveTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={
                active
                  ? "flex-1 cursor-pointer truncate rounded-lg bg-white px-2 py-2 text-xs font-semibold text-zinc-950 shadow-xs transition-colors dark:bg-[#1c1c1e] dark:text-white"
                  : "flex-1 cursor-pointer truncate rounded-lg px-2 py-2 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {effectiveTab === "payment" && (
        <form onSubmit={handlePaymentSubmit} className="space-y-3">
          {remaining > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPaymentType("settlement");
                  setPaymentAmount(String(remaining));
                }}
                className="cursor-pointer rounded-full border border-zinc-300 px-3 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Lunas ({formatRupiah(remaining)})
              </button>
              {order.paidAmount === 0 && halfTotal < remaining && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentType("dp");
                    setPaymentAmount(String(halfTotal));
                  }}
                  className="cursor-pointer rounded-full border border-zinc-300 px-3 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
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
            className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2.5 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {submitting ? "Memproses..." : "Catat Pembayaran"}
          </Button>
        </form>
      )}

      {effectiveTab === "handover" && canHandover && (
        <div className="space-y-3">
          {!order.agreement && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
              Peringatan: penyewa belum menandatangani surat perjanjian sewa.
              Anda tetap dapat melanjutkan serah terima atau meminta penyewa
              tanda tangan melalui tautan invoice terlebih dahulu.
            </p>
          )}
          {remaining > 0 && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
              Sisa tagihan {formatRupiah(remaining)}. Aman tetap diserahkan jika bayar di tempat, atau catat di tab Bayar.
            </p>
          )}

          <div className="space-y-2 rounded-xl bg-zinc-200/60 p-3 text-xs dark:bg-zinc-900">
            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
              Checklist Serah Terima
            </p>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={hoImeiChecked}
                onChange={(e) => setHoImeiChecked(e.target.checked)}
                className="h-4 w-4 rounded accent-[#007aff]"
              />
              <span>Unit & IMEI sesuai pesanan</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={hoAccessoriesChecked}
                onChange={(e) => setHoAccessoriesChecked(e.target.checked)}
                className="h-4 w-4 rounded accent-[#007aff]"
              />
              <span>Kelengkapan (kabel, case, dus) lengkap</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={hoCollateralChecked}
                onChange={(e) => setHoCollateralChecked(e.target.checked)}
                className="h-4 w-4 rounded accent-[#007aff]"
              />
              <span>Jaminan (KTP / SIM / identitas) diterima</span>
            </label>
          </div>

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
            onPress={() => {
              const checks = [
                ...(hoImeiChecked ? ["Unit & IMEI sesuai"] : []),
                ...(hoAccessoriesChecked ? ["Kelengkapan lengkap"] : []),
                ...(hoCollateralChecked ? ["Jaminan diterima"] : []),
              ];
              const combined = [
                checks.length > 0
                  ? `[Checklist Serah Terima: ${checks.join(", ")}]`
                  : "",
                processNotes.trim(),
              ]
                .filter(Boolean)
                .join(" ");
              void runProcess(
                { action: "handover", notes: combined },
                `Unit ${order.bookingCode} sudah diserahkan (Sedang Disewa).`,
                "return"
              );
            }}
            className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2.5 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {submitting ? "Memproses..." : "Konfirmasi Serah Terima Unit"}
          </Button>

          <OrderInspectionSection
            orderId={order.id}
            phase="handover"
            onNotify={onNotify}
          />
        </div>
      )}

      {effectiveTab === "return" && canReturn && (
        <div className="space-y-3">
          <form onSubmit={handleCompleteReturn} className="space-y-3">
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
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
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
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl bg-zinc-200/60 p-3 text-xs dark:bg-zinc-900">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                Checklist Pengembalian
              </p>
              <label className="flex cursor-pointer items-center gap-2 font-semibold text-red-600 dark:text-red-400">
                <input
                  type="checkbox"
                  checked={retIcloudOffChecked}
                  onChange={(e) => setRetIcloudOffChecked(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#007aff]"
                />
                <span>Wajib: iCloud Sign-Out & Find My iPhone OFF</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={retPhysicalOkChecked}
                  onChange={(e) => setRetPhysicalOkChecked(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#007aff]"
                />
                <span>Fisik unit, layar & baterai aman</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={retCollateralReturnedChecked}
                  onChange={(e) =>
                    setRetCollateralReturnedChecked(e.target.checked)
                  }
                  className="h-4 w-4 rounded accent-[#007aff]"
                />
                <span>Jaminan penyewa sudah dikembalikan</span>
              </label>
            </div>

            <Button
              type="submit"
              isDisabled={submitting || !retIcloudOffChecked}
              className="w-full cursor-pointer rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white data-[disabled]:opacity-45"
            >
              {submitting ? "Memproses..." : "Selesaikan Sewa"}
            </Button>
          </form>

          <OrderInspectionSection
            orderId={order.id}
            phase="return"
            onNotify={onNotify}
          />
        </div>
      )}

      {effectiveTab === "history" && (
        <div className="space-y-4">
          {order.payments.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-zinc-500 dark:text-zinc-400">
                Pembayaran ({order.payments.length})
              </p>
              <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {order.payments.map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <span className="truncate text-zinc-600 dark:text-zinc-300">
                      {pay.paymentMethod.name} ({pay.paymentType}) ·{" "}
                      {formatDateTimeId(pay.paidAt)}
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatRupiah(pay.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <OrderInspectionSection
            orderId={order.id}
            phase="handover"
            readOnly
          />

          {order.histories.length > 0 && (
            <div className="space-y-1 text-[11px]">
              <p className="font-semibold text-zinc-500 dark:text-zinc-400">
                Log Aktivitas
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
                  className="w-full cursor-pointer rounded-xl border border-red-300/70 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/70 dark:text-red-400 dark:hover:bg-red-950/30"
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
                    className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      onPress={() => setShowCancelForm(false)}
                      className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs dark:border-zinc-700"
                    >
                      Tutup
                    </Button>
                    <Button
                      type="submit"
                      isDisabled={submitting}
                      className="cursor-pointer rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white data-[disabled]:opacity-50"
                    >
                      Konfirmasi Batal
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
