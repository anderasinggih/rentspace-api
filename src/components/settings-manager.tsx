"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
  const router = useRouter();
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

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            Pengaturan RentalPlus
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Atur profil usaha, toleransi denda, pengingat WhatsApp, metode pembayaran, dan model AI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            Beranda
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Keluar
          </button>
        </div>
      </header>

      {error && (
        <p className="rounded-xl border border-red-900 bg-red-950/60 px-4 py-2.5 text-xs text-red-300">
          {error}
        </p>
      )}
      {feedback && (
        <p className="rounded-xl border border-emerald-900 bg-emerald-950/50 px-4 py-2.5 text-xs text-emerald-300">
          {feedback}
        </p>
      )}

      {Object.entries(grouped).map(([groupKey, items]) => (
        <section key={groupKey} className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-200">
            {GROUP_LABELS[groupKey] ?? groupKey}
          </h2>
          <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900">
            {items.map((item) => (
              <div
                key={item.settingKey}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 sm:w-64">
                  <p className="text-sm font-medium text-zinc-100">
                    {item.label}
                  </p>
                  <p className="text-xs font-mono text-zinc-500">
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
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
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
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
                    />
                  )}
                  <button
                    type="button"
                    disabled={savingKey === item.settingKey}
                    onClick={() => handleSaveSetting(item)}
                    className="shrink-0 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
                  >
                    {savingKey === item.settingKey ? "Menyimpan..." : "Simpan"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-200">
          Metode Pembayaran
        </h2>
        <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900">
          {methods.map((method) => (
            <div
              key={method.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="sm:w-48">
                <p className="text-sm font-medium text-zinc-100">{method.name}</p>
                <p className="text-xs font-mono text-zinc-500">{method.code}</p>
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
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
              />
              <label className="flex items-center gap-2 text-xs text-zinc-300">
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
              <button
                type="button"
                disabled={savingMethodId === method.id}
                onClick={() => handleSaveMethod(method)}
                className="shrink-0 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
              >
                {savingMethodId === method.id ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
