"use client";

import { KeyRound } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { AiKeySlotView } from "@/services/ai-keys.service";

interface AiKeysPanelProps {
  initialSlots: AiKeySlotView[];
}

export function AiKeysPanel({ initialSlots }: AiKeysPanelProps) {
  const [slots, setSlots] = useState<AiKeySlotView[]>(initialSlots);
  const [activeSlot, setActiveSlot] = useState<AiKeySlotView | null>(null);
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  function openSlotModal(slot: AiKeySlotView) {
    setActiveSlot(slot);
    setLabel(slot.label);
    setApiKey("");
    setIsActive(slot.isConfigured ? slot.isActive : true);
    setMessage(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeSlot) {
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/ai/keys", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotOrder: activeSlot.slotOrder,
          label,
          apiKey: apiKey || undefined,
          isActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        slots?: AiKeySlotView[];
      };
      if (!response.ok) {
        setMessage({
          type: "error",
          text: data.error ?? "Gagal menyimpan API Key.",
        });
        return;
      }
      if (data.slots) {
        setSlots(data.slots);
      }
      setActiveSlot(null);
      setMessage({
        type: "ok",
        text: `Slot #${activeSlot.slotOrder} berhasil disimpan terenkripsi.`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleClear(slotOrder: number) {
    const response = await fetch(`/api/ai/keys?slotOrder=${slotOrder}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { slots?: AiKeySlotView[] };
    if (data.slots) {
      setSlots(data.slots);
      setMessage({ type: "ok", text: `Slot #${slotOrder} dikosongkan.` });
    }
  }

  async function handleResetCooldown(slotOrder: number) {
    const response = await fetch("/api/ai/keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotOrder }),
    });
    const data = (await response.json()) as { slots?: AiKeySlotView[] };
    if (data.slots) {
      setSlots(data.slots);
      setMessage({ type: "ok", text: `Cooldown slot #${slotOrder} direset.` });
    }
  }

  const configuredCount = slots.filter((s) => s.isConfigured && s.isActive).length;

  return (
    <section className="space-y-3 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">
            Pool 10 API Key Gemini (Failover Otomatis)
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {configuredCount} dari 10 slot aktif. Sistem otomatis berpindah ke slot berikutnya saat limit atau error transien.
          </p>
        </div>
      </div>

      {message && (
        <p
          className={
            message.type === "error"
              ? "rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              : "rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {message.text}
        </p>
      )}

      <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        {slots.map((slot) => {
          const inCooldown =
            slot.cooldownUntil !== null &&
            new Date(slot.cooldownUntil) > new Date();
          return (
            <div
              key={slot.slotOrder}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-xs font-mono font-semibold dark:border-zinc-700">
                  {slot.slotOrder}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{slot.label}</p>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {!slot.isConfigured
                        ? "Belum diisi"
                        : inCooldown
                          ? "Cooldown"
                          : slot.isActive
                            ? "Aktif"
                            : "Nonaktif"}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {slot.maskedKey ?? "Klik Atur Key untuk mengisi"}
                    {slot.isConfigured
                      ? ` · ${slot.successCount} sukses / ${slot.errorCount} gagal`
                      : ""}
                  </p>
                  {slot.lastError && (
                    <p className="mt-0.5 text-[11px] text-red-600 dark:text-red-400">
                      {slot.lastError}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {inCooldown && (
                  <Button
                    type="button"
                    onPress={() => handleResetCooldown(slot.slotOrder)}
                    className="cursor-pointer rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    Reset Cooldown
                  </Button>
                )}
                <Button
                  type="button"
                  onPress={() => openSlotModal(slot)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{slot.isConfigured ? "Ubah Key" : "Atur Key"}</span>
                </Button>
                {slot.isConfigured && (
                  <Button
                    type="button"
                    onPress={() => handleClear(slot.slotOrder)}
                    className="cursor-pointer rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                  >
                    Hapus
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <FormSheet
        isOpen={activeSlot !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActiveSlot(null);
          }
        }}
        title={
          activeSlot
            ? `Atur API Key Gemini — Slot #${activeSlot.slotOrder}`
            : ""
        }
        subtitle="API Key disimpan terenkripsi AES-256-GCM di MySQL dan tidak ditampilkan ulang."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
              Label Penanda Slot
            </label>
            <input
              type="text"
              required
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Mis. Akun Google Utama"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
              Google Gemini API Key
            </label>
            <input
              type="password"
              required={!activeSlot?.isConfigured}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={
                activeSlot?.isConfigured
                  ? "Kosongkan bila tidak ingin mengganti key"
                  : "AIza..."
              }
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 text-sm font-mono dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <Switch
            isSelected={isActive}
            onChange={setIsActive}
            className="group inline-flex cursor-pointer items-center gap-3 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>{isActive ? "Aktif dalam rotasi failover" : "Nonaktif"}</span>
          </Switch>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setActiveSlot(null)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan API Key"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </section>
  );
}
