"use client";

import { KeyRound, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId } from "@/lib/format";
import type { AiKeySlotView } from "@/services/ai-keys.service";
import type { AiLogView } from "@/services/gemini.service";

interface FailoverLogsTabProps {
  slots: AiKeySlotView[];
  logs: AiLogView[];
  onSlotsChange: (slots: AiKeySlotView[]) => void;
  onNotify: (type: "ok" | "error", message: string) => void;
}

const LOG_STATUS_STYLE: Record<AiLogView["status"], string> = {
  success: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  failover: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  failed: "bg-red-500/15 text-red-600 dark:text-red-400",
};

const LOG_STATUS_LABEL: Record<AiLogView["status"], string> = {
  success: "Sukses",
  failover: "Failover",
  failed: "Gagal",
};

export function FailoverLogsTab({
  slots,
  logs,
  onSlotsChange,
  onNotify,
}: FailoverLogsTabProps) {
  const [resettingSlot, setResettingSlot] = useState<number | null>(null);

  async function handleResetCooldown(slotOrder: number) {
    setResettingSlot(slotOrder);
    try {
      const response = await fetch("/api/ai/keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotOrder }),
      });
      const payload = (await response.json()) as {
        error?: string;
        slots?: AiKeySlotView[];
      };
      if (!response.ok || !payload.slots) {
        onNotify("error", payload.error ?? "Gagal mereset cooldown slot.");
        return;
      }
      onSlotsChange(payload.slots);
      onNotify("ok", `Cooldown Slot #${slotOrder} berhasil direset.`);
    } finally {
      setResettingSlot(null);
    }
  }

  const configuredSlots = slots.filter((slot) => slot.isConfigured);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">
              Status Pool 10 Kunci Gemini API
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Rotasi berjalan otomatis berurutan dari Slot #1 ke Slot #10 saat rate limit atau error 5xx.
            </p>
          </div>
          <Link
            href="/settings/ai"
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Kelola 10 API Key</span>
          </Link>
        </div>

        {configuredSlots.length === 0 ? (
          <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Belum ada Gemini API Key terpasang. Tambahkan kunci di menu Pengaturan &gt; Gemini AI.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {configuredSlots.map((slot) => {
              const inCooldown = slot.isInCooldown;
              return (
                <div
                  key={slot.slotOrder}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-zinc-200 p-3.5 text-xs dark:border-zinc-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        Slot #{slot.slotOrder} · {slot.label}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500">
                        {slot.maskedKey}
                      </p>
                    </div>
                    <span
                      className={
                        !slot.isActive
                          ? "rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                          : inCooldown
                            ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400"
                            : "rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {!slot.isActive
                        ? "Nonaktif"
                        : inCooldown
                          ? "Cooldown"
                          : "Siap"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="tabular-nums">
                      Sukses: {slot.successCount} · Error: {slot.errorCount}
                    </span>
                    {inCooldown && (
                      <Button
                        type="button"
                        isDisabled={resettingSlot === slot.slotOrder}
                        onPress={() => {
                          void handleResetCooldown(slot.slotOrder);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Reset</span>
                      </Button>
                    )}
                  </div>

                  {slot.lastError && (
                    <p className="line-clamp-2 text-[11px] text-red-600 dark:text-red-400">
                      {slot.lastError}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">
            Riwayat Eksekusi & Failover ({logs.length} terakhir)
          </h2>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {logs.map((log) => (
            <div
              key={log.id}
              className="flex flex-col justify-between gap-2 px-5 py-3.5 text-xs sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${LOG_STATUS_STYLE[log.status]}`}
                  >
                    {LOG_STATUS_LABEL[log.status]}
                  </span>
                  <span className="font-mono font-medium">{log.modelName}</span>
                  {log.slotOrder !== null && (
                    <span className="text-zinc-500 dark:text-zinc-400">
                      · Slot #{log.slotOrder} ({log.keyLabel})
                    </span>
                  )}
                </div>
                {log.errorMessage && (
                  <p className="line-clamp-2 text-[11px] text-red-600 dark:text-red-400">
                    {log.errorMessage}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {log.promptTokens !== null && log.completionTokens !== null && (
                  <span className="tabular-nums">
                    {log.promptTokens}+{log.completionTokens} tok
                  </span>
                )}
                <span className="tabular-nums">{log.latencyMs} ms</span>
                <span>{formatDateTimeId(log.createdAt)}</span>
              </div>
            </div>
          ))}

          {logs.length === 0 && (
            <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada log panggilan Gemini AI.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
