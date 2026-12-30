"use client";

import { FormEvent, useMemo, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { DashboardFinanceCategoryItem } from "@/services/dashboard.service";

interface QuickCashSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branches: Array<{ id: number; name: string; code: string }>;
  defaultBranchId: number | null;
  categories: DashboardFinanceCategoryItem[];
  onSaved: () => Promise<void>;
}

function todayLocalIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function QuickCashSheet({
  open,
  onOpenChange,
  branches,
  defaultBranchId,
  categories,
  onSaved,
}: QuickCashSheetProps) {
  const [direction, setDirection] = useState<"expense" | "income">("expense");
  const [branchId, setBranchId] = useState<string>(() =>
    String(defaultBranchId ?? branches[0]?.id ?? "")
  );
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.direction === direction),
    [categories, direction]
  );

  const effectiveCategoryId = filteredCategories.some(
    (c) => String(c.id) === categoryId
  )
    ? categoryId
    : String(filteredCategories[0]?.id ?? "");

  const effectiveBranchId = branches.some((b) => String(b.id) === branchId)
    ? branchId
    : String(defaultBranchId ?? branches[0]?.id ?? "");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorText(null);
    const parsedAmount = Number(amount);
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setErrorText("Nominal harus lebih dari 0.");
      return;
    }
    if (!effectiveBranchId || !effectiveCategoryId) {
      setErrorText("Cabang dan kategori kas wajib tersedia.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: Number(effectiveBranchId),
          categoryId: Number(effectiveCategoryId),
          amount: parsedAmount,
          description: description.trim(),
          transactionDate: todayLocalIso(),
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorText(data.error ?? "Gagal mencatat kas.");
        return;
      }
      setAmount("");
      setDescription("");
      onOpenChange(false);
      await onSaved();
    } catch {
      setErrorText("Koneksi terputus saat menyimpan catatan kas.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormSheet
      isOpen={open}
      onOpenChange={onOpenChange}
      title="Catat Kas Cepat"
      subtitle="Catat pengeluaran atau pemasukan toko langsung ke buku kas cabang."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDirection("expense")}
            className={
              direction === "expense"
                ? "h-10 cursor-pointer rounded-xl bg-red-600 text-xs font-semibold text-white"
                : "h-10 cursor-pointer rounded-xl bg-zinc-200/80 text-xs font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }
          >
            Uang Keluar
          </button>
          <button
            type="button"
            onClick={() => setDirection("income")}
            className={
              direction === "income"
                ? "h-10 cursor-pointer rounded-xl bg-emerald-600 text-xs font-semibold text-white"
                : "h-10 cursor-pointer rounded-xl bg-zinc-200/80 text-xs font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }
          >
            Uang Masuk
          </button>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Nominal (Rp)
          </label>
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="50000"
            className="h-11 w-full rounded-xl bg-zinc-200/75 px-3.5 text-base font-bold tabular-nums text-zinc-900 outline-none focus:ring-2 focus:ring-[#007aff] dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-[#0a84ff]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Keterangan
          </label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              direction === "expense"
                ? "Beli kabel charger / bensin kurir"
                : "Pemasukan tambahan toko"
            }
            className="h-10 w-full rounded-xl bg-zinc-200/75 px-3.5 text-xs text-zinc-900 outline-none focus:ring-2 focus:ring-[#007aff] dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-[#0a84ff]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {branches.length > 1 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Cabang
              </label>
              <select
                value={effectiveBranchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="h-10 w-full cursor-pointer rounded-xl bg-zinc-200/75 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filteredCategories.length > 1 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Kategori
              </label>
              <select
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 w-full cursor-pointer rounded-xl bg-zinc-200/75 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              >
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {errorText && (
          <p className="rounded-xl bg-red-500/12 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
            {errorText}
          </p>
        )}

        <Button
          type="submit"
          isDisabled={submitting}
          className={
            direction === "expense"
              ? "h-10 w-full cursor-pointer rounded-xl bg-red-600 text-xs font-semibold text-white data-[disabled]:opacity-50"
              : "h-10 w-full cursor-pointer rounded-xl bg-emerald-600 text-xs font-semibold text-white data-[disabled]:opacity-50"
          }
        >
          {submitting
            ? "Menyimpan..."
            : direction === "expense"
              ? "Simpan Pengeluaran"
              : "Simpan Pemasukan"}
        </Button>
      </form>
    </FormSheet>
  );
}
