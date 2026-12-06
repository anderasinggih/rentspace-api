"use client";

import { useState } from "react";
import { Button } from "react-aria-components";
import type { SettingItemView } from "@/lib/settings";

interface PaymentMethodRow {
  id: number;
  code: string;
  name: string;
  accountInfo: string;
  isActive: boolean;
  sortOrder: number;
}

interface SettingsManagerProps {
  initialSettings: SettingItemView[];
  initialMethods: PaymentMethodRow[];
}

const GROUP_LABELS: Record<string, string> = {
  general: "Identitas & Kontak Usaha",
  rental_rules: "Aturan Sewa & Denda",
  reminder: "Pengingat WhatsApp Otomatis",
  transaction: "Format Transaksi & Invoice",
  ai: "Konfigurasi Gemini AI",
  appearance: "Tampilan Aplikasi",
};

export function SettingsManager({
  initialSettings,
  initialMethods,
}: SettingsManagerProps) {
  const [settings, setSettings] = useState(initialSettings);
  const [draftValues, setDraftValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialSettings.map((item) => [item.settingKey, item.value])
    )
  );
  const [methods, setMethods] = useState(initialMethods);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savingMethodId, setSavingMethodId] = useState<number | null>(null);

  const grouped = settings.reduce<Record<string, SettingItemView[]>>(
    (acc, item) => {
      const group = item.settingGroup;
      if (!acc[group]) {
        acc[group] = [];
      }
      acc[group].push(item);
      return acc;
    },
    {}
  );

  async function handleSaveSetting(item: SettingItemView) {
    setError(null);
    setFeedback(null);
    setSavingKey(item.settingKey);

    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settingKey: item.settingKey,
          settingGroup: item.settingGroup,
          label: item.label,
          valueType: item.valueType,
          isEncrypted: item.isEncrypted,
          value: draftValues[item.settingKey] ?? "",
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        items?: SettingItemView[];
      };
      if (!response.ok) {
        setError(data.error ?? "Gagal menyimpan pengaturan.");
        return;
      }
      if (data.items) {
        setSettings(data.items);
      }
      setFeedback(`Pengaturan "${item.label}" tersimpan.`);
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setSavingKey(null);
    }
  }

  async function handleSaveMethod(method: PaymentMethodRow) {
    setError(null);
    setFeedback(null);
    setSavingMethodId(method.id);

    try {
      const response = await fetch("/api/settings/dictionaries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: method.id,
          name: method.name,
          accountInfo: method.accountInfo,
          isActive: method.isActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        methods?: PaymentMethodRow[];
      };
      if (!response.ok) {
        setError(data.error ?? "Gagal memperbarui metode pembayaran.");
        return;
      }
      if (data.methods) {
        setMethods(data.methods);
      }
      setFeedback(`Metode "${method.name}" diperbarui.`);
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setSavingMethodId(null);
    }
  }

  return (
    <div className="space-y-8">
      {error && (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {error}
        </p>
      )}
      {feedback && (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      {Object.entries(grouped).map(([groupKey, items]) => (
        <section key={groupKey} className="space-y-2.5">
          <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {GROUP_LABELS[groupKey] ?? groupKey}
          </h2>
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            {items.map((item) => (
              <div
                key={item.settingKey}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 sm:w-64">
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {item.settingKey}
                  </p>
                </div>
                <div className="flex flex-1 items-center gap-2">
                  {item.settingKey === "terms_conditions" ? (
                    <textarea
                      rows={3}
                      value={draftValues[item.settingKey] ?? ""}
                      onChange={(event) =>
                        setDraftValues((prev) => ({
                          ...prev,
                          [item.settingKey]: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:focus:border-[#0a84ff]"
                    />
                  ) : (
                    <input
                      type={item.isEncrypted ? "password" : "text"}
                      value={draftValues[item.settingKey] ?? ""}
                      onChange={(event) =>
                        setDraftValues((prev) => ({
                          ...prev,
                          [item.settingKey]: event.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:focus:border-[#0a84ff]"
                    />
                  )}
                  <Button
                    type="button"
                    isDisabled={savingKey === item.settingKey}
                    onPress={() => handleSaveSetting(item)}
                    className="shrink-0 cursor-pointer rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white transition-opacity data-[hovered]:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff] focus:outline-none"
                  >
                    {savingKey === item.settingKey ? "Menyimpan..." : "Simpan"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Metode Pembayaran
        </h2>
        <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
          {methods.map((method) => (
            <div
              key={method.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="sm:w-48">
                <p className="text-sm font-medium">{method.name}</p>
                <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  {method.code}
                </p>
              </div>
              <input
                type="text"
                value={method.accountInfo}
                onChange={(event) =>
                  setMethods((prev) =>
                    prev.map((m) =>
                      m.id === method.id
                        ? { ...m, accountInfo: event.target.value }
                        : m
                    )
                  )
                }
                className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black dark:focus:border-[#0a84ff]"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={method.isActive}
                  onChange={(event) =>
                    setMethods((prev) =>
                      prev.map((m) =>
                        m.id === method.id
                          ? { ...m, isActive: event.target.checked }
                          : m
                      )
                    )
                  }
                />
                Aktif
              </label>
              <Button
                type="button"
                isDisabled={savingMethodId === method.id}
                onPress={() => handleSaveMethod(method)}
                className="shrink-0 cursor-pointer rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white transition-opacity data-[hovered]:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff] focus:outline-none"
              >
                {savingMethodId === method.id ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
