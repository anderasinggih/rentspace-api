"use client";

import Image from "next/image";
import { Button } from "react-aria-components";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { OrderInvoiceData } from "@/services/invoice.service";

interface InvoiceDocumentProps {
  data: OrderInvoiceData;
  selectedQrisIndex: number;
  onSelectQrisIndex: (index: number) => void;
}

const PAYMENT_TYPE_LABEL: Record<string, string> = {
  dp: "DP",
  settlement: "Pelunasan",
  penalty: "Denda",
  refund: "Refund",
};

function formatDurationLabel(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) {
    return `${hours / 24} hari`;
  }
  return `${hours} jam`;
}

export function InvoiceDocument({
  data,
  selectedQrisIndex,
  onSelectQrisIndex,
}: InvoiceDocumentProps) {
  const { order, business, activePaymentMethods, qrisOptions, qrisError } =
    data;
  const isCancelled = order.status.code === "cancel";
  const isPaidFull = order.remainingAmount === 0 && !isCancelled;

  const safeQrisIndex = Math.min(
    selectedQrisIndex,
    Math.max(0, qrisOptions.length - 1)
  );
  const selectedQris = qrisOptions[safeQrisIndex] ?? null;

  const otherMethods = selectedQris
    ? activePaymentMethods.filter(
        (method) => !method.code.toLowerCase().includes("qris")
      )
    : activePaymentMethods;

  return (
    <article className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100 sm:p-6 print:border-0 print:bg-white print:p-0 print:text-black">
      <header className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800 print:border-zinc-300">
        <div className="min-w-0 space-y-1">
          <Image
            src="/api/brand/WHITE.png"
            alt={business.name}
            width={136}
            height={24}
            unoptimized
            className="hidden h-5 w-auto object-contain dark:block print:hidden"
          />
          <Image
            src="/api/brand/BLACK.png"
            alt={business.name}
            width={136}
            height={24}
            unoptimized
            className="block h-5 w-auto object-contain dark:hidden print:block"
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {order.branch.name} · {order.branch.phone || business.phone}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-sm font-semibold">{order.bookingCode}</p>
          <p className="mt-0.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {order.status.label}
          </p>
        </div>
      </header>

      {isCancelled && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          Pesanan ini dibatalkan.
        </p>
      )}

      <section className="grid grid-cols-1 gap-4 rounded-xl bg-[#f5f5f7] p-4 text-xs dark:bg-black sm:grid-cols-2 print:bg-zinc-50">
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Penyewa
          </p>
          <p className="text-sm font-semibold">{order.customer.fullNameKtp}</p>
          <p className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
            {order.customer.phone}
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Jadwal Sewa
          </p>
          <p className="font-medium">{formatDateTimeId(order.startAt)}</p>
          <p className="text-zinc-600 dark:text-zinc-400">
            sampai {formatDateTimeId(order.endAt)}
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Rincian Biaya
        </h2>

        <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
          {order.items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 px-3.5 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  {item.modelName}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="font-mono">{item.unitCode}</span> ·{" "}
                  {item.color} · {formatDurationLabel(item.quantityHours)}
                </p>
              </div>
              <span className="shrink-0 font-semibold tabular-nums">
                {formatRupiah(item.subtotal)}
              </span>
            </div>
          ))}

          {order.voucherSnapshot && (
            <div className="flex items-center justify-between px-3.5 py-2.5 text-emerald-600 dark:text-emerald-400">
              <span>Diskon ({order.voucherSnapshot.promoCodeSnapshot})</span>
              <span className="font-medium tabular-nums">
                -{formatRupiah(order.voucherSnapshot.discountAmount)}
              </span>
            </div>
          )}

          {order.extraFeeAmount > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span>Biaya Tambahan</span>
              <span className="font-medium tabular-nums">
                {formatRupiah(order.extraFeeAmount)}
              </span>
            </div>
          )}

          {order.penaltyAmount > 0 && (
            <div className="flex items-center justify-between px-3.5 py-2.5 text-red-600 dark:text-red-400">
              <span>Denda Keterlambatan</span>
              <span className="font-medium tabular-nums">
                {formatRupiah(order.penaltyAmount)}
              </span>
            </div>
          )}

          {order.paidAmount === 0 ? (
            <div className="flex items-center justify-between bg-[#f5f5f7] px-3.5 py-3 text-sm font-semibold dark:bg-black print:bg-zinc-100">
              <span>Total Tagihan</span>
              <span className="tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black">
                {formatRupiah(order.totalAmount)}
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between bg-[#f5f5f7] px-3.5 py-2.5 font-semibold dark:bg-black print:bg-zinc-100">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatRupiah(order.totalAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">
                <span>Sudah Masuk</span>
                <span className="tabular-nums">
                  {formatRupiah(order.paidAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-3 text-sm font-semibold">
                <span>{isPaidFull ? "Status Tagihan" : "Sisa Tagihan"}</span>
                <span
                  className={
                    isPaidFull
                      ? "text-emerald-600 dark:text-emerald-400 print:text-black"
                      : "tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black"
                  }
                >
                  {isPaidFull ? "Lunas" : formatRupiah(order.remainingAmount)}
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {order.remainingAmount > 0 && !isCancelled && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            Cara Bayar
          </h2>

          <div className="space-y-2.5">
            <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 p-4 text-center dark:border-zinc-800 print:border-zinc-300">
              {selectedQris ? (
                <>
                  {qrisOptions.length > 1 && (
                    <div className="mb-3 inline-flex rounded-lg bg-[#f5f5f7] p-0.5 dark:bg-black print:hidden">
                      {qrisOptions.map((option, index) => (
                        <Button
                          key={option.label}
                          type="button"
                          onPress={() => onSelectQrisIndex(index)}
                          className={
                            index === safeQrisIndex
                              ? "cursor-pointer rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-xs dark:bg-[#1c1c1e] dark:text-white"
                              : "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
                          }
                        >
                          {option.label}
                        </Button>
                      ))}
                    </div>
                  )}
                  <div className="rounded-xl bg-white p-2.5">
                    <Image
                      src={selectedQris.dataUrl}
                      alt={`QRIS ${order.bookingCode}`}
                      width={176}
                      height={176}
                      unoptimized
                      className="h-44 w-44 object-contain"
                    />
                  </div>
                  <p className="mt-2 text-xs font-semibold">
                    {selectedQris.merchantName}
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black">
                    {formatRupiah(selectedQris.amount)}
                  </p>
                </>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {qrisError ?? "QRIS belum tersedia."}
                </p>
              )}
            </div>

            {otherMethods.length > 0 && (
              <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
                {otherMethods.map((method) => (
                  <div
                    key={method.id}
                    className="flex flex-col gap-0.5 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <p className="shrink-0 font-semibold">{method.name}</p>
                    <p className="text-zinc-600 dark:text-zinc-400 sm:text-right">
                      {method.accountInfo}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {order.payments.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            Riwayat Pembayaran
          </h2>
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
            {order.payments.map((payment) => (
              <div
                key={payment.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {PAYMENT_TYPE_LABEL[payment.paymentType] ??
                      payment.paymentType}{" "}
                    · {payment.methodName}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {formatDateTimeId(payment.paidAt)}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatRupiah(payment.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.agreementClauses.length === 0 &&
        business.termsConditions.trim().length > 0 && (
          <footer className="space-y-1 border-t border-zinc-200 pt-4 dark:border-zinc-800 print:border-zinc-300">
            <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Ketentuan
            </p>
            <p className="whitespace-pre-line text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {business.termsConditions}
            </p>
          </footer>
        )}
    </article>
  );
}
