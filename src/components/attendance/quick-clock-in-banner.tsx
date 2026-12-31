"use client";

import { LogIn } from "lucide-react";
import { useEffect, useState } from "react";
import type { PendingClockInBannerData } from "@/services/attendance.service";

const SESSION_CACHE_KEY = "rp_clock_banner_done_date";

export function QuickClockInBanner() {
  const [banner, setBanner] = useState<PendingClockInBannerData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const todayIso = new Date().toISOString().slice(0, 10);
    try {
      if (window.sessionStorage.getItem(SESSION_CACHE_KEY) === todayIso) {
        return;
      }
    } catch {}

    fetch("/api/attendance/today", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: PendingClockInBannerData | null) => {
        if (!active || !payload) {
          return;
        }
        if (!payload.needsClockIn) {
          try {
            window.sessionStorage.setItem(SESSION_CACHE_KEY, payload.workDate);
          } catch {}
          setBanner(null);
          return;
        }
        setBanner(payload);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  if (!banner || !banner.needsClockIn || !banner.branchId) {
    return null;
  }

  async function handleClockIn() {
    if (!banner?.branchId) {
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "clock_in",
          branchId: banner.branchId,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setErrorText(err.error ?? "Gagal absen masuk.");
        return;
      }
      try {
        window.sessionStorage.setItem(SESSION_CACHE_KEY, banner.workDate);
      } catch {}
      setBanner(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/90 pb-3 dark:border-zinc-800/90 print:hidden">
      <div className="min-w-0 text-xs">
        <span className="font-semibold text-zinc-950 dark:text-white">
          Shift Hari Ini
        </span>{" "}
        <span className="font-bold text-zinc-700 dark:text-zinc-300">
          {banner.branchCode}
        </span>{" "}
        <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
          {banner.startTime}–{banner.endTime}
        </span>
        {errorText && (
          <span className="ml-2 font-semibold text-red-600 dark:text-red-400">
            {errorText}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={() => void handleClockIn()}
        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        <LogIn className="h-3.5 w-3.5" />
        <span>{submitting ? "Mencatat..." : "Absen Masuk"}</span>
      </button>
    </div>
  );
}
