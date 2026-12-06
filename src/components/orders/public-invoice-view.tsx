"use client";

import { CheckCircle2, Printer, QrCode, RefreshCw } from "lucide-react";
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
  { code: "pending", label: "Menunggu Bayar" },
  { code: "paid", label: "Sudah Dibayar" },
  { code: "rent", label: "Sedang Disewa" },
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
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(
    initialData.order.updatedAt
  );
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
          setTimeout(() => setRecentlyUpdated(false), 6000);
        }
        setLastSyncedAt(new Date().toISOString());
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
    <div className="min-h-screen bg-[#f5f5f7] px-4 py-6 text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e] print:hidden">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            <span className="font-medium">Invoice Real-Time</span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              · Sinkron {formatDateTimeId(lastSyncedAt)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              isDisabled={refreshing}
              onPress={() => {
                void fetchLatest(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{refreshing ? "Memuat..." : "Segarkan"}</span>
            </Button>
            <Button
              type="button"
              onPress={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak / PDF</span>
            </Button>
          </div>
        </div>

        {recentlyUpdated && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300 print:hidden">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Data transaksi baru saja diperbarui otomatis oleh admin.
            </span>
          </div>
        )}

        <article className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-6 dark:border-zinc-800 dark:bg-[#1c1c1e] print:border-0 print:bg-white print:p-0">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800 print:border-zinc-300">
            <div className="space-y-1">
              <p className="text-lg font-semibold tracking-tight">
                {business.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 print:text-zinc-600">
                {order.branch.name} · {order.branch.address ?? business.address}
              </p>
              <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400 print:text-zinc-600">
                WhatsApp: {order.branch.phone || business.phone}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Invoice & Kode Booking
              </p>
              <p className="font-mono text-lg font-semibold">
                {order.bookingCode}
              </p>
              <p className="text-xs font-semibold text-[#007aff] dark:text-[#0a84ff] print:text-black">
                {order.status.label}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Dibuat: {formatDateTimeId(order.createdAt)}
              </p>
            </div>
          </div>

          {isCancelled ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              Transaksi ini berstatus Dibatalkan.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PROGRESS_STEPS.map((step, index) => {
                const reached = activeStepIndex >= index;
                const current = activeStepIndex === index;
                return (
                  <div
                    key={step.code}
                    className={
                      current
                        ? "rounded-xl border border-[#007aff] bg-[#007aff]/10 px-3 py-2.5 text-center dark:border-[#0a84ff] dark:bg-[#0a84ff]/15"
                        : reached
                          ? "rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-center"
                          : "rounded-xl border border-zinc-200 px-3 py-2.5 text-center opacity-55 dark:border-zinc-800"
                    }
                  >
                    <p className="text-[11px] font-semibold">{step.label}</p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 bg-[#f5f5f7] p-4 text-xs dark:border-zinc-800 dark:bg-black sm:grid-cols-2 print:border-zinc-300 print:bg-zinc-50">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Data Penyewa
              </p>
              <p className="text-sm font-semibold">
                {order.customer.fullNameKtp}
              </p>
              <p className="font-mono">{order.customer.phone}</p>
              <p className="text-zinc-600 dark:text-zinc-400 print:text-zinc-700">
                {order.customer.address}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Periode Sewa
              </p>
              <p>
                Mulai:{" "}
                <span className="font-medium">
                  {formatDateTimeId(order.startAt)}
                </span>
              </p>
              <p>
                Selesai:{" "}
                <span className="font-medium">
                  {formatDateTimeId(order.endAt)}
                </span>
              </p>
              {order.notes && (
                <p className="pt-1 text-zinc-600 dark:text-zinc-400 print:text-zinc-700">
                  Catatan: {order.notes}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Rincian Tagihan
            </p>
            <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold">
                      {item.unitCode}
                    </span>{" "}
                    · {item.modelName}
                    <span className="ml-2 text-zinc-500">
                      ({item.quantityHours} jam)
                    </span>
                  </div>
                  <span className="font-medium tabular-nums">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}

              {order.voucherSnapshot && (
                <div className="flex items-center justify-between px-4 py-2.5 text-xs text-emerald-600 dark:text-emerald-400">
                  <span>
                    Voucher {order.voucherSnapshot.promoCodeSnapshot} (
                    {order.voucherSnapshot.promoNameSnapshot})
                  </span>
                  <span className="tabular-nums">
                    -{formatRupiah(order.voucherSnapshot.discountAmount)}
                  </span>
                </div>
              )}

              {order.extraFeeAmount > 0 && (
                <div className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <span>Biaya Tambahan</span>
                  <span className="tabular-nums">
                    {formatRupiah(order.extraFeeAmount)}
                  </span>
                </div>
              )}

              {order.penaltyAmount > 0 && (
                <div className="flex items-center justify-between px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
                  <span>Denda Keterlambatan</span>
                  <span className="tabular-nums">
                    {formatRupiah(order.penaltyAmount)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between bg-[#f5f5f7] px-4 py-3 text-sm font-semibold dark:bg-black print:bg-zinc-100">
                <span>Total Tagihan</span>
                <span className="tabular-nums">
                  {formatRupiah(order.totalAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between px-4 py-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span>Sudah Dibayar</span>
                <span className="tabular-nums">
                  {formatRupiah(order.paidAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between px-4 py-3 text-sm font-semibold">
                <span>Sisa Tagihan</span>
                <span className="tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black">
                  {formatRupiah(order.remainingAmount)}
                </span>
              </div>
            </div>
          </div>

          {order.remainingAmount > 0 && !isCancelled && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 sm:grid-cols-2 print:border-zinc-300">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-[#007aff] dark:text-[#0a84ff]" />
                  <p className="text-xs font-semibold uppercase tracking-wider">
                    Bayar via QRIS Dinamis
                  </p>
                </div>

                {selectedQris ? (
                  <>
                    {qrisOptions.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 print:hidden">
                        {qrisOptions.map((option, index) => (
                          <Button
                            key={option.label}
                            type="button"
                            onPress={() => setSelectedQrisIndex(index)}
                            className={
                              index === selectedQrisIndex
                                ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                                : "cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-[11px] font-medium dark:border-zinc-700"
                            }
                          >
                            {option.label}
                          </Button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-white p-4 text-zinc-900 dark:border-zinc-700">
                      <Image
                        src={selectedQris.dataUrl}
                        alt={`QRIS Dinamis ${order.bookingCode}`}
                        width={208}
                        height={208}
                        unoptimized
                        className="h-52 w-52 object-contain"
                      />
                      <p className="mt-2 text-xs font-semibold">
                        {selectedQris.merchantName}
                      </p>
                      <p className="text-sm font-semibold tabular-nums text-[#007aff]">
                        {formatRupiah(selectedQris.amount)}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Scan QRIS ini — nominal otomatis terisi
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    {qrisError ?? "QRIS Dinamis belum tersedia."}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Metode Pembayaran Lainnya
                </p>
                <div className="space-y-2">
                  {activePaymentMethods.map((method) => (
                    <div
                      key={method.id}
                      className="rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800 print:border-zinc-300"
                    >
                      <p className="font-semibold">{method.name}</p>
                      <p className="mt-0.5 text-zinc-600 dark:text-zinc-400 print:text-zinc-700">
                        {method.accountInfo}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {order.payments.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Riwayat Pembayaran
              </p>
              <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
                {order.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">
                        {PAYMENT_TYPE_LABEL[payment.paymentType] ??
                          payment.paymentType}
                      </span>{" "}
                      · {payment.methodName}
                      {payment.referenceNumber && (
                        <span className="ml-1.5 font-mono text-zinc-500">
                          ({payment.referenceNumber})
                        </span>
                      )}
                      <p className="text-[11px] text-zinc-500">
                        {formatDateTimeId(payment.paidAt)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatRupiah(payment.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-zinc-200 pt-4 text-[11px] leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 print:border-zinc-300 print:text-zinc-700">
            <p className="mb-1 font-semibold uppercase tracking-wider">
              Syarat & Ketentuan Sewa
            </p>
            <p className="whitespace-pre-line">{business.termsConditions}</p>
          </div>
        </article>
      </div>
    </div>
  );
}
