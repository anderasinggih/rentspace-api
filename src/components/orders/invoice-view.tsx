"use client";

import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Printer,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "react-aria-components";
import type { OrderInvoiceData } from "@/services/invoice.service";
import { InvoiceAgreementSection } from "./invoice-agreement-section";
import { InvoiceDocument } from "./invoice-document";

interface InvoiceViewProps {
  data: OrderInvoiceData;
  canProcess?: boolean;
}

export function InvoiceView({ data, canProcess = false }: InvoiceViewProps) {
  const router = useRouter();
  const [selectedQrisIndex, setSelectedQrisIndex] = useState(
    Math.max(0, data.qrisOptions.length - 1)
  );
  const [copiedWa, setCopiedWa] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  async function handleCopyWa() {
    const shareLink =
      data.publicUrl ?? `${window.location.origin}${data.publicPath}`;
    const textWithLink = data.publicUrl
      ? data.waInvoiceText
      : `${data.waInvoiceText}\n\n*Link Invoice:*\n${shareLink}`;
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

      <InvoiceDocument
        data={data}
        selectedQrisIndex={selectedQrisIndex}
        onSelectQrisIndex={setSelectedQrisIndex}
      />

      <InvoiceAgreementSection
        data={data}
        mode="admin"
        canProcess={canProcess}
        onUpdated={async () => {
          router.refresh();
        }}
      />
    </div>
  );
}
