"use client";

import { CheckCircle2, Download, FileSignature, Send } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId } from "@/lib/format";
import type { OrderInvoiceData } from "@/services/invoice.service";
import { SignaturePad } from "./signature-pad";

interface InvoiceAgreementSectionProps {
  data: OrderInvoiceData;
  mode: "public" | "admin";
  publicToken?: string;
  canProcess?: boolean;
  onUpdated?: () => Promise<void>;
}

export function InvoiceAgreementSection({
  data,
  mode,
  publicToken,
  canProcess = false,
  onUpdated,
}: InvoiceAgreementSectionProps) {
  const [accepted, setAccepted] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const { order, agreement, agreementDocumentNumber, agreementClauses } = data;
  const isCancelled = order.status.code === "cancel";
  const unitSummary = order.items
    .map((item) => `${item.modelName} (${item.unitCode})`)
    .join(", ");
  const pdfDownloadHref =
    mode === "public" && publicToken
      ? `/api/public/invoice/${encodeURIComponent(order.bookingCode)}/agreement/pdf?t=${encodeURIComponent(publicToken)}`
      : `/api/orders/${order.id}/agreement`;

  async function handleSignSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!publicToken) {
      return;
    }
    if (!accepted) {
      setFeedback({
        type: "error",
        text: "Centang konfirmasi persetujuan terlebih dahulu.",
      });
      return;
    }
    if (!signatureDataUrl) {
      setFeedback({
        type: "error",
        text: "Mohon goreskan tanda tangan Anda pada kotak yang tersedia.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/public/invoice/${encodeURIComponent(order.bookingCode)}/agreement`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: publicToken,
            signatureDataUrl,
            acceptedTerms: true,
          }),
        }
      );
      const payload = (await response.json()) as {
        error?: string;
        waSent?: boolean;
      };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menyimpan surat perjanjian.",
        });
        return;
      }

      if (onUpdated) {
        await onUpdated();
      }

      setFeedback({
        type: "ok",
        text: payload.waSent
          ? "Perjanjian selesai ditandatangani. File PDF resmi sudah dikirim ke WhatsApp Anda."
          : "Perjanjian selesai ditandatangani dan tersimpan. File PDF resmi siap diunduh.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendWa() {
    setResending(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/orders/${order.id}/agreement`, {
        method: "POST",
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal mengirim ulang PDF ke WhatsApp.",
        });
        return;
      }
      if (onUpdated) {
        await onUpdated();
      }
      setFeedback({
        type: "ok",
        text: "Salinan PDF surat perjanjian berhasil dikirim ulang ke WhatsApp penyewa.",
      });
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="space-y-3.5 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-6 print:hidden">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="flex min-w-0 items-center gap-2">
          <FileSignature className="h-4 w-4 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
          <h2 className="truncate text-sm font-semibold tracking-tight">
            Surat Perjanjian Sewa
          </h2>
        </div>

        {agreement ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            <span>Sudah TTD</span>
          </span>
        ) : (
          <span className="shrink-0 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {isCancelled ? "Dibatalkan" : "Belum TTD"}
          </span>
        )}
      </div>

      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      {agreement ? (
        <div className="space-y-3">
          <div className="space-y-1 rounded-xl bg-[#f5f5f7] px-3.5 py-3 text-xs dark:bg-black">
            <p className="font-medium">
              {agreement.documentNumber} ·{" "}
              <span className="font-semibold">{agreement.signerName}</span>
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Ditandatangani {formatDateTimeId(agreement.signedAt)}
              {agreement.waSentAt
                ? ` · PDF terkirim ke WA`
                : agreement.waSendError
                  ? ` · Kirim WA tertunda`
                  : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={pdfDownloadHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh PDF Perjanjian</span>
            </a>

            {mode === "admin" && canProcess && (
              <Button
                type="button"
                isDisabled={resending}
                onPress={() => {
                  void handleResendWa();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {resending ? "Mengirim..." : "Kirim Ulang PDF ke WA"}
                </span>
              </Button>
            )}
          </div>
        </div>
      ) : isCancelled ? (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Transaksi dibatalkan.
        </p>
      ) : mode === "admin" ? (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          Penyewa belum menandatangani surat perjanjian. Kirim tautan invoice
          agar penyewa bisa tanda tangan dari HP-nya.
        </p>
      ) : (
        <form onSubmit={handleSignSubmit} className="space-y-3.5">
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            Dokumen{" "}
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {agreementDocumentNumber}
            </span>{" "}
            untuk sewa <strong>{unitSummary}</strong> atas nama{" "}
            <strong>{order.customer.fullNameKtp}</strong>:
          </p>

          {agreementClauses.length > 0 && (
            <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
              {agreementClauses.map((clause, idx) => (
                <li key={idx}>{clause}</li>
              ))}
            </ol>
          )}

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#f5f5f7] px-3 py-2.5 text-xs leading-relaxed dark:bg-black">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              className="mt-0.5 shrink-0"
            />
            <span>
              Saya <strong>{order.customer.fullNameKtp}</strong> menyetujui
              ketentuan sewa di atas.
            </span>
          </label>

          <SignaturePad disabled={submitting} onChange={setSignatureDataUrl} />

          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              PDF resmi otomatis dikirim ke WhatsApp Anda.
            </p>
            <Button
              type="submit"
              isDisabled={submitting || !accepted || !signatureDataUrl}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#007aff] px-4 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              <FileSignature className="h-3.5 w-3.5" />
              <span>
                {submitting ? "Memproses..." : "Setujui & Tanda Tangani"}
              </span>
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
