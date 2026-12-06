"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import type { SettingItemView } from "@/lib/settings";

interface OrderStatusRow {
  id: number;
  code: string;
  label: string;
  sortOrder: number;
  isFinal: boolean;
  blocksSchedule: boolean;
}

interface PaymentMethodRow {
  id: number;
  code: string;
  name: string;
  accountInfo: string;
  isActive: boolean;
  sortOrder: number;
}

interface FinancialCategoryRow {
  id: number;
  code: string;
  name: string;
  direction: "income" | "expense";
  isActive: boolean;
}

interface SettingsManagerProps {
  initialSettings: SettingItemView[];
  initialStatuses: OrderStatusRow[];
  initialMethods: PaymentMethodRow[];
  initialCategories: FinancialCategoryRow[];
}

export function SettingsManager({
  initialSettings,
  initialStatuses,
  initialMethods,
  initialCategories,
}: SettingsManagerProps) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [draftValues, setDraftValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialSettings.map((item) => [item.settingKey, item.value])
    )
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [statuses, setStatuses] = useState(initialStatuses);
  const [methods, setMethods] = useState(initialMethods);
  const [categories, setCategories] = useState(initialCategories);

  const [statusCode, setStatusCode] = useState("");
  const [statusLabel, setStatusLabel] = useState("");
  const [statusOrder, setStatusOrder] = useState("1");

  const [methodCode, setMethodCode] = useState("");
  const [methodName, setMethodName] = useState("");
  const [methodAccount, setMethodAccount] = useState("");

  const [catCode, setCatCode] = useState("");
  const [catName, setCatName] = useState("");
  const [catDirection, setCatDirection] = useState<"income" | "expense">("income");

  async function refreshDictionaries() {
    const response = await fetch("/api/settings/dictionaries");
    if (!response.ok) {
      return;
    }
    const data = (await response.json()) as {
      statuses: OrderStatusRow[];
      methods: PaymentMethodRow[];
      categories: FinancialCategoryRow[];
    };
    setStatuses(data.statuses);
    setMethods(data.methods);
    setCategories(data.categories);
  }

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
        setSavingKey(null);
        return;
      }
      if (data.items) {
        setSettings(data.items);
        if (item.isEncrypted) {
          setDraftValues((prev) => ({ ...prev, [item.settingKey]: "" }));
        }
      }
      setFeedback(`Pengaturan "${item.label}" tersimpan.`);
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setSavingKey(null);
    }
  }

  async function handleAddDictionary(
    event: FormEvent<HTMLFormElement>,
    payload: Record<string, unknown>,
    reset: () => void
  ) {
    event.preventDefault();
    setError(null);
    setFeedback(null);

    const response = await fetch("/api/settings/dictionaries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Gagal menambahkan data master.");
      return;
    }
    reset();
    await refreshDictionaries();
    setFeedback("Data master berhasil ditambahkan.");
  }

  async function handleDeleteDictionary(kind: string, id: number) {
    setError(null);
    setFeedback(null);
    const response = await fetch(
      `/api/settings/dictionaries?kind=${encodeURIComponent(kind)}&id=${id}`,
      { method: "DELETE" }
    );
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Gagal menghapus data master.");
      return;
    }
    await refreshDictionaries();
    setFeedback("Data master dihapus.");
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
            Pengaturan Sistem Dinamis
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Seluruh konfigurasi usaha, WhatsApp, cron, dan master data disimpan di MySQL.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            Kembali ke Beranda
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

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-zinc-200">
          Konfigurasi Aplikasi & Integrasi
        </h2>
        <div className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900">
          {settings.map((item) => (
            <div
              key={item.settingKey}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 sm:w-64">
                <p className="text-sm font-medium text-zinc-100">{item.label}</p>
                <p className="text-xs font-mono text-zinc-500">
                  {item.settingKey} ·{" "}
                  {item.isConfigured ? "Tersimpan" : "Belum diisi"}
                </p>
              </div>
              <div className="flex flex-1 items-center gap-2">
                <input
                  type={item.isEncrypted ? "password" : "text"}
                  value={draftValues[item.settingKey] ?? ""}
                  onChange={(event) =>
                    setDraftValues((prev) => ({
                      ...prev,
                      [item.settingKey]: event.target.value,
                    }))
                  }
                  placeholder={
                    item.isEncrypted && item.isConfigured
                      ? "Tersimpan terenkripsi (isi untuk ganti)"
                      : "Masukkan nilai..."
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                />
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

      <section className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-100">Status Transaksi</h2>
          <form
            onSubmit={(event) =>
              handleAddDictionary(
                event,
                {
                  kind: "order_status",
                  code: statusCode,
                  label: statusLabel,
                  sortOrder: Number.parseInt(statusOrder, 10),
                  blocksSchedule: true,
                },
                () => {
                  setStatusCode("");
                  setStatusLabel("");
                }
              )
            }
            className="space-y-2"
          >
            <input
              type="text"
              required
              value={statusCode}
              onChange={(event) => setStatusCode(event.target.value)}
              placeholder="kode (mis. booked)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="text"
              required
              value={statusLabel}
              onChange={(event) => setStatusLabel(event.target.value)}
              placeholder="label (mis. Terjadwal)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="number"
              min={0}
              required
              value={statusOrder}
              onChange={(event) => setStatusOrder(event.target.value)}
              placeholder="urutan"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-950"
            >
              Tambah Status
            </button>
          </form>
          <ul className="divide-y divide-zinc-800 text-xs">
            {statuses.map((row) => (
              <li key={row.id} className="flex items-center justify-between py-2">
                <span>
                  {row.label}{" "}
                  <span className="font-mono text-zinc-500">({row.code})</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteDictionary("order_status", row.id)}
                  className="text-zinc-500 hover:text-red-400"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-100">Metode Pembayaran</h2>
          <form
            onSubmit={(event) =>
              handleAddDictionary(
                event,
                {
                  kind: "payment_method",
                  code: methodCode,
                  name: methodName,
                  accountInfo: methodAccount,
                  sortOrder: methods.length + 1,
                },
                () => {
                  setMethodCode("");
                  setMethodName("");
                  setMethodAccount("");
                }
              )
            }
            className="space-y-2"
          >
            <input
              type="text"
              required
              value={methodCode}
              onChange={(event) => setMethodCode(event.target.value)}
              placeholder="kode (mis. bca)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="text"
              required
              value={methodName}
              onChange={(event) => setMethodName(event.target.value)}
              placeholder="nama (mis. Transfer BCA)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="text"
              required
              value={methodAccount}
              onChange={(event) => setMethodAccount(event.target.value)}
              placeholder="no rekening / info"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-950"
            >
              Tambah Metode
            </button>
          </form>
          <ul className="divide-y divide-zinc-800 text-xs">
            {methods.map((row) => (
              <li key={row.id} className="flex items-center justify-between py-2">
                <span>
                  {row.name}{" "}
                  <span className="font-mono text-zinc-500">({row.code})</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteDictionary("payment_method", row.id)}
                  className="text-zinc-500 hover:text-red-400"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-100">Kategori Keuangan</h2>
          <form
            onSubmit={(event) =>
              handleAddDictionary(
                event,
                {
                  kind: "financial_category",
                  code: catCode,
                  name: catName,
                  direction: catDirection,
                },
                () => {
                  setCatCode("");
                  setCatName("");
                }
              )
            }
            className="space-y-2"
          >
            <input
              type="text"
              required
              value={catCode}
              onChange={(event) => setCatCode(event.target.value)}
              placeholder="kode (mis. rental_income)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <input
              type="text"
              required
              value={catName}
              onChange={(event) => setCatName(event.target.value)}
              placeholder="nama kategori"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            />
            <select
              value={catDirection}
              onChange={(event) =>
                setCatDirection(event.target.value as "income" | "expense")
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
            >
              <option value="income">Pemasukan</option>
              <option value="expense">Pengeluaran</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-zinc-100 px-3 py-2 text-xs font-medium text-zinc-950"
            >
              Tambah Kategori
            </button>
          </form>
          <ul className="divide-y divide-zinc-800 text-xs">
            {categories.map((row) => (
              <li key={row.id} className="flex items-center justify-between py-2">
                <span>
                  {row.name}{" "}
                  <span className="font-mono text-zinc-500">
                    ({row.direction === "income" ? "Masuk" : "Keluar"})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleDeleteDictionary("financial_category", row.id)
                  }
                  className="text-zinc-500 hover:text-red-400"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
