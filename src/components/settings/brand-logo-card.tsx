"use client";

import { RotateCcw, Upload } from "lucide-react";
import Image from "next/image";
import { ChangeEvent, useRef, useState } from "react";
import { IosSpinner } from "@/components/ui/ios-spinner";
import type { BrandSlot } from "@/lib/brand-assets";

interface BrandStatus {
  hasCustomWhite: boolean;
  hasCustomBlack: boolean;
  hasCustomIcon: boolean;
  version: number;
}

interface BrandLogoCardProps {
  initialStatus: BrandStatus;
  canWrite: boolean;
}

const BRAND_ROWS: Array<{
  slot: BrandSlot;
  title: string;
  description: string;
  previewPath: string;
  darkBg: boolean;
  square: boolean;
  statusKey: "hasCustomWhite" | "hasCustomBlack" | "hasCustomIcon";
}> = [
  {
    slot: "WHITE",
    title: "Logo Mode Gelap",
    description: "Dipakai di header, login, & landing page saat tema gelap.",
    previewPath: "/api/brand/WHITE.png",
    darkBg: true,
    square: false,
    statusKey: "hasCustomWhite",
  },
  {
    slot: "BLACK",
    title: "Logo Mode Terang & PDF",
    description: "Dipakai saat tema terang, invoice cetak, & surat perjanjian PDF.",
    previewPath: "/api/brand/BLACK.png",
    darkBg: false,
    square: false,
    statusKey: "hasCustomBlack",
  },
  {
    slot: "ICON",
    title: "Ikon Browser & PWA",
    description:
      "Favicon tab browser & ikon Save to Homescreen (kosong = ikut logo).",
    previewPath: "/api/brand/icon-192.png",
    darkBg: true,
    square: true,
    statusKey: "hasCustomIcon",
  },
];

export function BrandLogoCard({
  initialStatus,
  canWrite,
}: BrandLogoCardProps) {
  const [status, setStatus] = useState<BrandStatus>(initialStatus);
  const [busySlot, setBusySlot] = useState<BrandSlot | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const fileRefs = useRef<Record<BrandSlot, HTMLInputElement | null>>({
    WHITE: null,
    BLACK: null,
    ICON: null,
  });

  async function handleUpload(
    slot: BrandSlot,
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setBusySlot(slot);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("slot", slot);
      formData.append("file", file);

      const response = await fetch("/api/settings/brand", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as BrandStatus & {
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "err",
          text: payload.error ?? "Gagal mengunggah logo.",
        });
        return;
      }
      setStatus({
        hasCustomWhite: payload.hasCustomWhite,
        hasCustomBlack: payload.hasCustomBlack,
        hasCustomIcon: payload.hasCustomIcon,
        version: Date.now(),
      });
      setFeedback({ type: "ok", text: "Logo & ikon berhasil diperbarui." });
    } finally {
      setBusySlot(null);
    }
  }

  async function handleReset(slot: BrandSlot) {
    setBusySlot(slot);
    setFeedback(null);
    try {
      const response = await fetch(`/api/settings/brand?slot=${slot}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as BrandStatus & {
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "err",
          text: payload.error ?? "Gagal mereset logo.",
        });
        return;
      }
      setStatus({
        hasCustomWhite: payload.hasCustomWhite,
        hasCustomBlack: payload.hasCustomBlack,
        hasCustomIcon: payload.hasCustomIcon,
        version: Date.now(),
      });
      setFeedback({ type: "ok", text: "Logo dikembalikan ke bawaan." });
    } finally {
      setBusySlot(null);
    }
  }

  return (
    <section className="space-y-2 border-t border-zinc-200/90 pt-6 dark:border-zinc-800/90">
      <div>
        <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
          Logo &amp; Ikon Aplikasi
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Upload PNG/JPG/WebP (maks 2 MB). Perubahan langsung dipakai di web,
          invoice, PDF, dan ikon PWA.
        </p>
      </div>

      {feedback && (
        <p
          className={
            feedback.type === "err"
              ? "rounded-xl bg-red-500/12 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400"
              : "rounded-xl bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          }
        >
          {feedback.text}
        </p>
      )}

      <div className="divide-y divide-zinc-200/90 border-t border-zinc-200/90 dark:divide-zinc-800/90 dark:border-zinc-800/90">
        {BRAND_ROWS.map((row) => {
          const isCustom = status[row.statusKey];
          const isBusy = busySlot === row.slot;
          return (
            <div
              key={row.slot}
              className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div
                  className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800 ${
                    row.square ? "h-11 w-11 p-1.5" : "h-11 w-28 px-2.5 py-1.5"
                  } ${row.darkBg ? "bg-zinc-950" : "bg-white"}`}
                >
                  <Image
                    src={`${row.previewPath}?v=${status.version}`}
                    alt={row.title}
                    width={row.square ? 44 : 112}
                    height={44}
                    unoptimized
                    className="h-full w-full object-contain"
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-zinc-950 dark:text-white sm:text-sm">
                      {row.title}
                    </p>
                    <span
                      className={
                        isCustom
                          ? "text-[11px] font-semibold text-[#007aff] dark:text-[#0a84ff]"
                          : "text-[11px] text-zinc-500 dark:text-zinc-400"
                      }
                    >
                      {isCustom ? "Custom" : "Bawaan"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {row.description}
                  </p>
                </div>
              </div>

              {canWrite && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <input
                    ref={(el) => {
                      fileRefs.current[row.slot] = el;
                    }}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleUpload(row.slot, e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileRefs.current[row.slot]?.click()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
                  >
                    {isBusy ? (
                      <IosSpinner size="sm" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{isCustom ? "Ganti" : "Upload"}</span>
                  </button>

                  {isCustom && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleReset(row.slot)}
                      title="Kembalikan ke logo bawaan"
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl bg-zinc-200/85 px-2.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-300/80 disabled:opacity-50 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
