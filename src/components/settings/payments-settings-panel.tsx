"use client";

import { Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";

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
  const [sheetOpen, setSheetOpen] = useState(false);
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
      setSheetOpen(false);
      setFeedback("Metode pembayaran baru ditambahkan.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-4">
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

      <div className="flex justify-end">
        <Button
          type="button"
          onPress={() => setSheetOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Metode</span>
        </Button>
      </div>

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

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Tambah Metode Pembayaran"
        subtitle="Tambahkan kanal pembayaran baru untuk invoice dan kasir."
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Nama Metode
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Mis. Transfer Mandiri"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Informasi Rekening / Instruksi
            </label>
            <input
              type="text"
              required
              value={newAccountInfo}
              onChange={(event) => setNewAccountInfo(event.target.value)}
              placeholder="Nomor rekening atau instruksi pembayaran"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={adding}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {adding ? "Menambah..." : "Simpan Metode"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
