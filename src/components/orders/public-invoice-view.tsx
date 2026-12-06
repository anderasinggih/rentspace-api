"use client";

import { CheckCircle2, Printer, RefreshCw } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { OrderInvoiceData } from "@/services/invoice.service";

interface PublicInvoiceViewProps {
  initialData: OrderInvoiceData;
  token: string;
}

const PROGRESS_STEPS = [
  { code: "pending", label: "Pending" },
  { code: "paid", label: "Dibayar" },
  { code: "rent", label: "Disewa" },
  { code: "completed", label: "Selesai" },
] as const;

const PAYMENT_TYPE_LABEL: Record<string, string> = {
  dp: "DP",
  settlement: "Pelunasan",
  penalty: "Denda",
  refund: "Refund",
};

function computeFingerprint(data: OrderInvoiceData): string {
  return [
    data.order.status.code,
    data.order.totalAmount,
    data.order.paidAmount,
    data.order.penaltyAmount,
    data.order.extraFeeAmount,
    data.order.startAt,
    data.order.endAt,
    data.order.payments.length,
    data.order.updatedAt,
  ].join("|");
}

export function PublicInvoiceView({
  initialData,
  token,
}: PublicInvoiceViewProps) {
  const [data, setData] = useState<OrderInvoiceData>(initialData);
  const [selectedQrisIndex, setSelectedQrisIndex] = useState(
    Math.max(0, initialData.qrisOptions.length - 1)
  );
  const [refreshing, setRefreshing] = useState(false);
  const [recentlyUpdated, setRecentlyUpdated] = useState(false);
  const fingerprintRef = useRef<string>(computeFingerprint(initialData));

  const fetchLatest = useCallback(
    async (manual = false) => {
      if (manual) {
        setRefreshing(true);
      }
      try {
        const response = await fetch(
          `/api/public/invoice/${encodeURIComponent(data.order.bookingCode)}?t=${encodeURIComponent(token)}`,
          { cache: "no-store" }
        );
        if (!response.ok) {
          return;
        }
        const nextData = (await response.json()) as OrderInvoiceData;
        const nextFingerprint = computeFingerprint(nextData);
        if (nextFingerprint !== fingerprintRef.current) {
          fingerprintRef.current = nextFingerprint;
          setData(nextData);
          setSelectedQrisIndex((prev) =>
            Math.min(prev, Math.max(0, nextData.qrisOptions.length - 1))
          );
          setRecentlyUpdated(true);
          setTimeout(() => setRecentlyUpdated(false), 5000);
        }
      } catch {
        return;
      } finally {
        if (manual) {
          setRefreshing(false);
        }
      }
    },
    [data.order.bookingCode, token]
  );

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLatest(false);
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [fetchLatest]);

  const { order, business, activePaymentMethods, qrisOptions, qrisError } =
    data;
  const selectedQris =
    qrisOptions[Math.min(selectedQrisIndex, Math.max(0, qrisOptions.length - 1))] ??
    null;

  const isCancelled = order.status.code === "cancel";
  const activeStepIndex = PROGRESS_STEPS.findIndex(
    (step) => step.code === order.status.code
  );

  return (
    <div className="min-h-screen bg-[#f5f5f7] px-3 py-4 text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] sm:px-5 sm:py-6 print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-xl space-y-3">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            <span>Live</span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              isDisabled={refreshing}
              onPress={() => {
                void fetchLatest(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium dark:border-zinc-700 dark:bg-[#1c1c1e]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{refreshing ? "..." : "Segarkan"}</span>
            </Button>
            <Button
              type="button"
              onPress={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak</span>
            </Button>
          </div>
        </div>

        {recentlyUpdated && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 print:hidden">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Status transaksi diperbarui.</span>
          </div>
        )}

        <article className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-5 print:border-0 print:bg-white print:p-0">
          <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800 print:border-zinc-300">
            <div className="min-w-0">
              <p className="text-sm font-semibold sm:text-base">
                {business.name}
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {order.branch.name} · {order.branch.phone || business.phone}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-sm font-semibold">
                {order.bookingCode}
              </p>
              <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-zinc-800">
                {order.status.label}
              </span>
            </div>
          </div>

          {isCancelled ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              Transaksi dibatalkan.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {PROGRESS_STEPS.map((step, index) => {
                const reached = activeStepIndex >= index;
                const current = activeStepIndex === index;
                return (
                  <div
                    key={step.code}
                    className={
                      current
                        ? "rounded-lg border border-[#007aff] bg-[#007aff]/10 py-1.5 text-center text-[10px] font-semibold dark:border-[#0a84ff] dark:bg-[#0a84ff]/15 sm:text-[11px]"
                        : reached
                          ? "rounded-lg border border-emerald-500/40 bg-emerald-500/10 py-1.5 text-center text-[10px] font-medium sm:text-[11px]"
                          : "rounded-lg border border-zinc-200 py-1.5 text-center text-[10px] opacity-50 dark:border-zinc-800 sm:text-[11px]"
                    }
                  >
                    {step.label}
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 rounded-xl bg-[#f5f5f7] p-3 text-xs dark:bg-black sm:grid-cols-2 print:bg-zinc-50">
            <div className="space-y-0.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Penyewa
              </p>
              <p className="font-semibold">{order.customer.fullNameKtp}</p>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {order.customer.phone}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Jadwal Sewa
              </p>
              <p className="text-[11px]">{formatDateTimeId(order.startAt)}</p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                s/d {formatDateTimeId(order.endAt)}
              </p>
            </div>
          </div>

          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold">
                    {item.unitCode}
                  </span>{" "}
                  · {item.modelName}{" "}
                  <span className="text-zinc-500">({item.quantityHours}j)</span>
                </div>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatRupiah(item.subtotal)}
                </span>
              </div>
            ))}

            {order.voucherSnapshot && (
              <div className="flex items-center justify-between px-3 py-2 text-emerald-600 dark:text-emerald-400">
                <span>Promo {order.voucherSnapshot.promoCodeSnapshot}</span>
                <span className="tabular-nums">
                  -{formatRupiah(order.voucherSnapshot.discountAmount)}
                </span>
              </div>
            )}

            {order.extraFeeAmount > 0 && (
              <div className="flex items-center justify-between px-3 py-2">
                <span>Biaya Tambahan</span>
                <span className="tabular-nums">
                  {formatRupiah(order.extraFeeAmount)}
                </span>
              </div>
            )}

            {order.penaltyAmount > 0 && (
              <div className="flex items-center justify-between px-3 py-2 text-red-600 dark:text-red-400">
                <span>Denda Telat</span>
                <span className="tabular-nums">
                  {formatRupiah(order.penaltyAmount)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between bg-[#f5f5f7] px-3 py-2.5 font-semibold dark:bg-black print:bg-zinc-100">
              <span>Total</span>
              <span className="tabular-nums">
                {formatRupiah(order.totalAmount)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-2 text-zinc-500 dark:text-zinc-400">
              <span>Dibayar</span>
              <span className="tabular-nums">
                {formatRupiah(order.paidAmount)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3 py-2.5 text-sm font-semibold">
              <span>Sisa Tagihan</span>
              <span className="tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black">
                {formatRupiah(order.remainingAmount)}
              </span>
            </div>
          </div>

          {order.remainingAmount > 0 && !isCancelled && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 p-3 text-center dark:border-zinc-800 print:border-zinc-300">
                {selectedQris ? (
                  <>
                    {qrisOptions.length > 1 && (
                      <div className="mb-2 flex gap-1 print:hidden">
                        {qrisOptions.map((option, index) => (
                          <Button
                            key={option.label}
                            type="button"
                            onPress={() => setSelectedQrisIndex(index)}
                            className={
                              index === selectedQrisIndex
                                ? "cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-[10px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                                : "cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 text-[10px] font-medium dark:border-zinc-700"
                            }
                          >
                            {option.label}
                          </Button>
                        ))}
                      </div>
                    )}
                    <div className="rounded-lg bg-white p-2">
                      <Image
                        src={selectedQris.dataUrl}
                        alt={`QRIS ${order.bookingCode}`}
                        width={168}
                        height={168}
                        unoptimized
                        className="h-40 w-40 object-contain"
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-semibold">
                      {selectedQris.merchantName}
                    </p>
                    <p className="text-xs font-semibold tabular-nums text-[#007aff] dark:text-[#0a84ff]">
                      {formatRupiah(selectedQris.amount)}
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    {qrisError ?? "QRIS belum tersedia."}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Metode Pembayaran
                </p>
                {activePaymentMethods.map((method) => (
                  <div
                    key={method.id}
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800 print:border-zinc-300"
                  >
                    <p className="font-medium">{method.name}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {method.accountInfo}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {order.payments.length > 0 && (
            <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800">
              {order.payments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <span className="font-medium">
                      {PAYMENT_TYPE_LABEL[payment.paymentType] ??
                        payment.paymentType}
                    </span>{" "}
                    · {payment.methodName}
                    <p className="text-[10px] text-zinc-500">
                      {formatDateTimeId(payment.paidAt)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatRupiah(payment.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="border-t border-zinc-200 pt-3 whitespace-pre-line text-[10px] leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 print:border-zinc-300">
            {business.termsConditions}
          </p>
        </article>
      </div>
    </div>
  );
}
