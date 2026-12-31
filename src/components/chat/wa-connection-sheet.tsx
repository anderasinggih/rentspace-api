"use client";

import { BellRing, Power, QrCode, RefreshCw } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { WaBotStatusView } from "@/services/wa-gateway.service";

interface WaConnectionSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  botStatus: WaBotStatusView;
  onBotStatusChange: (status: WaBotStatusView) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

const STATUS_LABEL: Record<WaBotStatusView["status"], string> = {
  open: "Terhubung",
  connecting: "Scan QR",
  close: "Terputus",
  offline: "Offline",
};

export function WaConnectionSheet({
  isOpen,
  onOpenChange,
  botStatus,
  onBotStatusChange,
  onNotify,
}: WaConnectionSheetProps) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/whatsapp/status", {
          cache: "no-store",
        });
        const payload = (await response.json()) as {
          bot?: WaBotStatusView;
        };
        if (!cancelled && payload.bot) {
          onBotStatusChange(payload.bot);
        }
      } catch {
        return;
      }
    }

    void poll();
    const timer = setInterval(() => {
      void poll();
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isOpen, onBotStatusChange]);

  async function refreshStatus() {
    setBusy(true);
    try {
      const response = await fetch("/api/whatsapp/status", {
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        bot?: WaBotStatusView;
        error?: string;
      };
      if (payload.bot) {
        onBotStatusChange(payload.bot);
      } else if (payload.error) {
        onNotify("error", payload.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function runBotAction(action: "reconnect" | "logout") {
    setBusy(true);
    try {
      const response = await fetch("/api/whatsapp/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as {
        bot?: WaBotStatusView;
        error?: string;
      };
      if (!response.ok || !payload.bot) {
        onNotify(
          "error",
          payload.error ?? "Gagal mengirim perintah ke WhatsApp Bot."
        );
        return;
      }
      onBotStatusChange(payload.bot);
      onNotify(
        "ok",
        action === "logout"
          ? "Sesi diputuskan. Scan QR baru untuk menyambung."
          : "Menyambung ulang WhatsApp..."
      );
    } finally {
      setBusy(false);
    }
  }

  async function triggerRemindersNow() {
    setBusy(true);
    try {
      const response = await fetch("/api/cron/reminders", { method: "POST" });
      const payload = (await response.json()) as {
        queued?: number;
        sent?: number;
        failed?: number;
        error?: string;
      };
      if (!response.ok) {
        onNotify("error", payload.error ?? "Gagal menjalankan pengingat.");
        return;
      }
      onNotify(
        "ok",
        `Pengingat selesai dijalankan: ${payload.queued ?? 0} dijadwalkan, ${payload.sent ?? 0} terkirim, ${payload.failed ?? 0} gagal.`
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Koneksi WhatsApp"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-zinc-200 bg-[#f5f5f7] p-4 text-xs space-y-1.5 dark:border-zinc-800 dark:bg-black">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500 dark:text-zinc-400">Status</span>
            <span className="font-semibold">
              {STATUS_LABEL[botStatus.status]}
            </span>
          </div>
          {botStatus.phone && (
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">Nomor</span>
              <span className="font-mono font-medium">{botStatus.phone}</span>
            </div>
          )}
          {botStatus.pushName && (
            <div className="flex items-center justify-between">
              <span className="text-zinc-500 dark:text-zinc-400">Akun</span>
              <span className="font-medium">{botStatus.pushName}</span>
            </div>
          )}
          {botStatus.historySync && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">
                Riwayat Chat
              </span>
              <span className="text-right font-medium tabular-nums">
                {botStatus.historySync.status === "syncing"
                  ? `Menyinkronkan${botStatus.historySync.progress !== null ? ` ${botStatus.historySync.progress}%` : "..."} (${botStatus.historySync.totalChatsSynced} chat · ${botStatus.historySync.totalMessagesSynced} pesan)`
                  : botStatus.historySync.status === "completed"
                    ? `Tersinkron (${botStatus.historySync.totalChatsSynced} chat · ${botStatus.historySync.totalMessagesSynced} pesan)`
                    : "Siap saat scan QR baru"}
              </span>
            </div>
          )}
          {botStatus.error && (
            <p className="pt-1 text-[11px] text-red-600 dark:text-red-400">
              {botStatus.error}
            </p>
          )}
        </div>

        {botStatus.qrDataUrl ? (
          <div className="flex flex-col items-center rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 dark:border-zinc-700">
            <Image
              src={botStatus.qrDataUrl}
              alt="QR Pairing WhatsApp Bot"
              width={224}
              height={224}
              unoptimized
              className="h-56 w-56 object-contain"
            />
            <p className="mt-2 text-xs font-medium">
              Scan lewat WhatsApp → Perangkat Tertaut
            </p>
          </div>
        ) : (
          botStatus.status === "offline" && (
            <p className="rounded-xl bg-zinc-200/70 px-3.5 py-2.5 text-xs font-medium text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              Bot WhatsApp sedang offline.
            </p>
          )
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button
            type="button"
            isDisabled={busy}
            onPress={() => {
              void triggerRemindersNow();
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <BellRing className="h-3.5 w-3.5" />
            <span>Cek Pengingat Sekarang</span>
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              isDisabled={busy}
              onPress={() => {
                void refreshStatus();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </Button>

            {botStatus.status !== "offline" && (
              <>
                <Button
                  type="button"
                  isDisabled={busy}
                  onPress={() => {
                    void runBotAction("reconnect");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Reconnect</span>
                </Button>
                <Button
                  type="button"
                  isDisabled={busy}
                  onPress={() => {
                    void runBotAction("logout");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>Sync Semua Chat (Scan QR)</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </FormSheet>
  );
}
