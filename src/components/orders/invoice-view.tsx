"use client";

import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Printer,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { OrderInvoiceData } from "@/services/invoice.service";

interface InvoiceViewProps {
  data: OrderInvoiceData;
}

const PAYMENT_TYPE_LABEL: Record<string, string> = {
  dp: "DP",
  settlement: "Pelunasan",
  penalty: "Denda",
  refund: "Refund",
};

export function InvoiceView({ data }: InvoiceViewProps) {
  const { order, business, activePaymentMethods, qrisOptions, qrisError, waInvoiceText } =
    data;
  const [selectedQrisIndex, setSelectedQrisIndex] = useState(
    Math.max(0, qrisOptions.length - 1)
  );
  const [copiedWa, setCopiedWa] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedQris = qrisOptions[selectedQrisIndex] ?? null;

  async function handleCopyWa() {
    const shareLink =
      data.publicUrl ?? `${window.location.origin}${data.publicPath}`;
    const textWithLink = data.publicUrl
      ? waInvoiceText
      : `${waInvoiceText}\n\n*Invoice Real-Time:*\n${shareLink}`;
    await navigator.clipboard.writeText(textWithLink);
    setCopiedWa(true);
    setTimeout(() => setCopiedWa(false), 2000);
  }

  async function handleCopyPublicLink() {
    const shareLink =
      data.publicUrl ?? `${window.location.origin}${data.publicPath}`;
    await navigator.clipboard.writeText(shareLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali</span>
        </Link>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            onPress={() => {
              void handleCopyPublicLink();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-100"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            <span>{copiedLink ? "Disalin" : "Link"}</span>
          </Button>
          <Link
            href={data.publicPath}
            target="_blank"
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Lihat</span>
          </Link>
          <Button
            type="button"
            onPress={() => {
              void handleCopyWa();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-100"
          >
            {copiedWa ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedWa ? "Disalin" : "Teks WA"}</span>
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

      <article className="rounded-xl border border-zinc-200 bg-white p-4 space-y-4 text-zinc-900 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100 sm:rounded-2xl sm:p-5 print:border-0 print:bg-white print:p-0 print:text-black">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800 print:border-zinc-300">
          <div className="min-w-0">
            <p className="text-sm font-semibold sm:text-base">{business.name}</p>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              {order.branch.name} · {order.branch.phone || business.phone}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-sm font-semibold">{order.bookingCode}</p>
            <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-zinc-800">
              {order.status.label}
            </span>
          </div>
        </div>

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
                <span className="font-mono font-semibold">{item.unitCode}</span>{" "}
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
            <span className="tabular-nums">{formatRupiah(order.totalAmount)}</span>
          </div>

          <div className="flex items-center justify-between px-3 py-2 text-zinc-500 dark:text-zinc-400">
            <span>Dibayar</span>
            <span className="tabular-nums">{formatRupiah(order.paidAmount)}</span>
          </div>

          <div className="flex items-center justify-between px-3 py-2.5 text-sm font-semibold">
            <span>Sisa Tagihan</span>
            <span className="tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black">
              {formatRupiah(order.remainingAmount)}
            </span>
          </div>
        </div>

        {order.remainingAmount > 0 && order.status.code !== "cancel" && (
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
  );
}
