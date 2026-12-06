"use client";

import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Printer,
  QrCode,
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
      : `${waInvoiceText}\n\n*Pantau Invoice Real-Time:*\n${shareLink}`;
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Transaksi</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onPress={() => {
              void handleCopyPublicLink();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-100"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedLink ? "Link Publik Disalin" : "Salin Link Pelanggan"}
            </span>
          </Button>
          <Link
            href={data.publicPath}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Buka Link</span>
          </Link>
          <Button
            type="button"
            onPress={() => {
              void handleCopyWa();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#1c1c1e] dark:text-zinc-100"
          >
            {copiedWa ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedWa ? "Teks WA Disalin" : "Salin Teks WA"}</span>
          </Button>
          <Button
            type="button"
            onPress={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak / PDF</span>
          </Button>
        </div>
      </div>

      <article className="mx-auto max-w-3xl rounded-2xl border border-zinc-200 bg-white p-6 space-y-6 text-zinc-900 dark:border-zinc-800 dark:bg-[#1c1c1e] dark:text-zinc-100 print:max-w-none print:border-0 print:bg-white print:p-0 print:text-black">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800 print:border-zinc-300">
          <div className="space-y-1">
            <p className="text-lg font-semibold tracking-tight">
              {business.name}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 print:text-zinc-600">
              {order.branch.name} · {order.branch.address ?? business.address}
            </p>
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 print:text-zinc-600">
              WhatsApp: {order.branch.phone || business.phone}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Invoice & Kode Booking
            </p>
            <p className="font-mono text-lg font-semibold">{order.bookingCode}</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Status:{" "}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100 print:text-black">
                {order.status.label}
              </span>
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Dibuat: {formatDateTimeId(order.createdAt)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 bg-[#f5f5f7] p-4 text-xs dark:border-zinc-800 dark:bg-black sm:grid-cols-2 print:border-zinc-300 print:bg-zinc-50">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Data Penyewa
            </p>
            <p className="text-sm font-semibold">{order.customer.fullNameKtp}</p>
            <p className="font-mono">{order.customer.phone}</p>
            <p>{order.customer.email}</p>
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
              <span className="font-medium">{formatDateTimeId(order.endAt)}</span>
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
            Rincian Biaya Sewa
          </p>
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800 print:divide-zinc-300 print:border-zinc-300">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">{item.unitCode}</span>{" "}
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
              <div className="flex items-center justify-between px-4 py-2.5 text-xs text-emerald-600 dark:text-emerald-400 print:text-emerald-700">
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
              <div className="flex items-center justify-between px-4 py-2.5 text-xs text-red-600 dark:text-red-400 print:text-red-700">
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

            <div className="flex items-center justify-between px-4 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 print:text-zinc-700">
              <span>Sudah Dibayar</span>
              <span className="tabular-nums">{formatRupiah(order.paidAmount)}</span>
            </div>

            <div className="flex items-center justify-between px-4 py-3 text-sm font-semibold">
              <span>Sisa Tagihan</span>
              <span className="tabular-nums text-[#007aff] dark:text-[#0a84ff] print:text-black">
                {formatRupiah(order.remainingAmount)}
              </span>
            </div>
          </div>
        </div>

        {order.remainingAmount > 0 && order.status.code !== "cancel" && (
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 sm:grid-cols-2 print:border-zinc-300">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#007aff] dark:text-[#0a84ff]" />
                <p className="text-xs font-semibold uppercase tracking-wider">
                  Pembayaran QRIS Dinamis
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
                      Nominal terkunci otomatis via QRIS Dinamis
                    </p>
                  </div>
                </>
              ) : (
                <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  {qrisError ?? "QRIS Dinamis tidak tersedia untuk order ini."}
                </p>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Kanal Pembayaran Lainnya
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
              Riwayat Pembayaran Tercatat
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
  );
}
