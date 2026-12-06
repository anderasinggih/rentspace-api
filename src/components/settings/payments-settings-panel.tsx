"use client";

import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";

interface PaymentMethodRow {
  id: number;
  code: string;
  name: string;
  accountInfo: string;
  isActive: boolean;
  sortOrder: number;
}

interface PaymentsSettingsPanelProps {
  initialMethods: PaymentMethodRow[];
}

export function PaymentsSettingsPanel({
  initialMethods,
}: PaymentsSettingsPanelProps) {
  const [methods, setMethods] = useState(initialMethods);
  const [newName, setNewName] = useState("");
  const [newAccountInfo, setNewAccountInfo] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(method: PaymentMethodRow) {
    setError(null);
    setFeedback(null);
    setSavingId(method.id);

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
    } finally {
      setSavingId(null);
    }
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setAdding(true);

    try {
      const response = await fetch("/api/settings/dictionaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          accountInfo: newAccountInfo,
          isActive: true,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        methods?: PaymentMethodRow[];
      };
      if (!response.ok) {
        setError(data.error ?? "Gagal menambah metode pembayaran.");
        return;
      }
      if (data.methods) {
        setMethods(data.methods);
      }
      setNewName("");
      setNewAccountInfo("");
      setFeedback("Metode pembayaran baru ditambahkan.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-6">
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

      <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        {methods.map((method) => (
          <div
            key={method.id}
            className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center"
          >
            <div className="sm:w-52">
              <input
                type="text"
                value={method.name}
                onChange={(event) =>
                  setMethods((prev) =>
                    prev.map((m) =>
                      m.id === method.id
                        ? { ...m, name: event.target.value }
                        : m
                    )
                  )
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm font-medium focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
              />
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
              className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
            />

            <Switch
              isSelected={method.isActive}
              onChange={(selected) =>
                setMethods((prev) =>
                  prev.map((m) =>
                    m.id === method.id ? { ...m, isActive: selected } : m
                  )
                )
              }
              className="group inline-flex cursor-pointer items-center gap-2 text-xs font-medium"
            >
              <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
                <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
              </div>
              <span>{method.isActive ? "Aktif" : "Nonaktif"}</span>
            </Switch>

            <Button
              type="button"
              isDisabled={savingId === method.id}
              onPress={() => handleSave(method)}
              className="shrink-0 cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {savingId === method.id ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]"
      >
        <h2 className="text-sm font-semibold">Tambah Metode Pembayaran</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            required
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Nama Metode (mis. Transfer Mandiri)"
            className="sm:w-64 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />
          <input
            type="text"
            required
            value={newAccountInfo}
            onChange={(event) => setNewAccountInfo(event.target.value)}
            placeholder="Nomor rekening atau instruksi pembayaran"
            className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />
          <Button
            type="submit"
            isDisabled={adding}
            className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {adding ? "Menambah..." : "Tambah Metode"}
          </Button>
        </div>
      </form>
    </div>
  );
}
