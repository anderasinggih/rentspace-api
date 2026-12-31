"use client";

import { Printer, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "react-aria-components";
import type { OrderInvoiceData } from "@/services/invoice.service";
import { InvoiceAgreementSection } from "./invoice-agreement-section";
import { InvoiceDocument } from "./invoice-document";

interface PublicInvoiceViewProps {
  initialData: OrderInvoiceData;
  token: string;
}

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
    data.agreement?.id ?? 0,
    data.agreement?.waSentAt ?? "",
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

  return (
    <div className="rp-safe-page min-h-screen bg-[#f5f5f7] px-4 text-[#1c1c1e] dark:bg-black dark:text-[#f5f5f7] sm:px-6 print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-xl space-y-3.5">
        <div className="flex items-center justify-end gap-1.5 print:hidden">
          <Button
            type="button"
            isDisabled={refreshing}
            onPress={() => {
              void fetchLatest(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{refreshing ? "Memuat..." : "Segarkan"}</span>
          </Button>
          <Button
            type="button"
            onPress={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak</span>
          </Button>
        </div>

        <InvoiceDocument
          data={data}
          selectedQrisIndex={selectedQrisIndex}
          onSelectQrisIndex={setSelectedQrisIndex}
        />

        <InvoiceAgreementSection
          data={data}
          mode="public"
          publicToken={token}
          onUpdated={() => fetchLatest(false)}
        />
      </div>
    </div>
  );
}
