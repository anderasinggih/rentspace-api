"use client";

import { Download, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { FinanceOverviewData } from "@/services/finance.service";

interface FinanceWorkspaceProps {
  initialData: FinanceOverviewData;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function FinanceWorkspace({ initialData }: FinanceWorkspaceProps) {
  const [data, setData] = useState<FinanceOverviewData>(initialData);
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [startDateFilter, setStartDateFilter] = useState<string>("");
  const [endDateFilter, setEndDateFilter] = useState<string>("");
  const [loadingFilter, setLoadingFilter] = useState(false);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [branchId, setBranchId] = useState<string>(
    initialData.branches[0] ? String(initialData.branches[0].id) : ""
  );
  const manualCategories = data.categories.filter((cat) => !cat.isSystem);
  const selectableCategories =
    manualCategories.length > 0 ? manualCategories : data.categories;
  const [categoryId, setCategoryId] = useState<string>(
    selectableCategories[0] ? String(selectableCategories[0].id) : ""
  );
  const [amount, setAmount] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [transactionDate, setTransactionDate] = useState<string>(
    getTodayDateString()
  );
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function buildFilterQuery(
    nextBranch = branchFilter,
    nextStart = startDateFilter,
    nextEnd = endDateFilter
  ): string {
    const params = new URLSearchParams();
    if (nextBranch && nextBranch !== "all") {
      params.set("branchId", nextBranch);
    }
    if (nextStart) {
      params.set("startDate", nextStart);
    }
    if (nextEnd) {
      params.set("endDate", nextEnd);
    }
    const str = params.toString();
    return str ? `?${str}` : "";
  }

  async function applyFilter(
    nextBranch = branchFilter,
    nextStart = startDateFilter,
    nextEnd = endDateFilter
  ) {
    setError(null);
    setLoadingFilter(true);
    try {
      const response = await fetch(
        `/api/finance${buildFilterQuery(nextBranch, nextStart, nextEnd)}`,
        { cache: "no-store" }
      );
      const payload = (await response.json()) as
        | FinanceOverviewData
        | { error?: string };
      if (!response.ok || !("totals" in payload)) {
        const errPayload = payload as { error?: string };
        setError(errPayload.error ?? "Gagal memuat data keuangan.");
        return;
      }
      setData(payload);
    } finally {
      setLoadingFilter(false);
    }
  }

  async function handleCreateEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);

    try {
      const response = await fetch(
        `/api/finance${buildFilterQuery()}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branchId: Number(branchId),
            categoryId: Number(categoryId),
            amount: Number(amount),
            description,
            transactionDate: `${transactionDate}T12:00:00`,
          }),
        }
      );
      const payload = (await response.json()) as
        | (FinanceOverviewData & { id?: number })
        | { error?: string };

      if (!response.ok || !("totals" in payload)) {
        const errPayload = payload as { error?: string };
        setError(errPayload.error ?? "Gagal mencatat transaksi keuangan.");
        return;
      }

      setData(payload);
      setAmount("");
      setDescription("");
      setSheetOpen(false);
      setFeedback("Catatan transaksi kas berhasil disimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEntry(entryId: number) {
    setError(null);
    setFeedback(null);
    setDeletingId(entryId);

    try {
      const response = await fetch(`/api/finance${buildFilterQuery()}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entryId }),
      });
      const payload = (await response.json()) as
        | FinanceOverviewData
        | { error?: string };

      if (!response.ok || !("totals" in payload)) {
        const errPayload = payload as { error?: string };
        setError(errPayload.error ?? "Gagal menghapus catatan keuangan.");
        return;
      }

      setData(payload);
      setFeedback("Catatan transaksi manual dihapus.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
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

      <div className="flex flex-wrap items-end justify-between gap-2.5 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-4">
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-end">
          <div className="col-span-2 space-y-1 sm:col-span-1">
            <label className="text-[10px] text-zinc-500 dark:text-zinc-400">
              Cabang
            </label>
            <select
              value={branchFilter}
              onChange={(event) => {
                const next = event.target.value;
                setBranchFilter(next);
                void applyFilter(next, startDateFilter, endDateFilter);
              }}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-black sm:w-auto"
            >
              <option value="all">Semua Cabang</option>
              {data.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-zinc-500 dark:text-zinc-400">
              Dari
            </label>
            <input
              type="date"
              value={startDateFilter}
              onChange={(event) => setStartDateFilter(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-black sm:w-auto"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-zinc-500 dark:text-zinc-400">
              Sampai
            </label>
            <input
              type="date"
              value={endDateFilter}
              onChange={(event) => setEndDateFilter(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-black sm:w-auto"
            />
          </div>

          <Button
            type="button"
            isDisabled={loadingFilter}
            onPress={() => {
              void applyFilter();
            }}
            className="col-span-2 cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700 sm:col-span-1"
          >
            {loadingFilter ? "..." : "Filter"}
          </Button>
        </div>

        <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
          <a
            href={`/api/finance/export${buildFilterQuery()}`}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </a>

          <Button
            type="button"
            onPress={() => setSheetOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3.5 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Catat Kas</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-4">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Pemasukan
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-xl">
            {formatRupiah(data.totals.income)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-4">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Pengeluaran
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-red-600 dark:text-red-400 sm:text-xl">
            {formatRupiah(data.totals.expense)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:rounded-2xl sm:p-4">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Saldo Bersih
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
            {formatRupiah(data.totals.net)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <h2 className="text-sm font-semibold">Ringkasan per Cabang</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.branchSummary.map((branch) => (
            <div
              key={branch.branchId}
              className="rounded-xl border border-zinc-200 p-4 space-y-1.5 text-xs dark:border-zinc-800"
            >
              <p className="text-sm font-semibold">{branch.branchName}</p>
              <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                <span>Pemasukan</span>
                <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(branch.income)}
                </span>
              </div>
              <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                <span>Pengeluaran</span>
                <span className="font-medium tabular-nums text-red-600 dark:text-red-400">
                  {formatRupiah(branch.expense)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-zinc-200 pt-1.5 font-semibold dark:border-zinc-800">
                <span>Saldo Bersih</span>
                <span className="tabular-nums">{formatRupiah(branch.net)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">
            Buku Kas ({data.entries.length} mutasi)
          </h2>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {data.entries.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={
                      entry.direction === "income"
                        ? "rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                        : "rounded-md bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400"
                    }
                  >
                    {entry.direction === "income" ? "Pemasukan" : "Pengeluaran"}
                  </span>
                  <span className="text-xs font-semibold">
                    {entry.categoryName}
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    · {entry.branchName}
                  </span>
                  {entry.orderId && entry.bookingCode ? (
                    <Link
                      href={`/orders/${entry.orderId}/invoice`}
                      className="rounded-md border border-zinc-300 px-2 py-0.5 font-mono text-[11px] text-[#007aff] dark:border-zinc-700 dark:text-[#0a84ff]"
                    >
                      {entry.bookingCode}
                    </Link>
                  ) : (
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      Input Manual
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-700 dark:text-zinc-300">
                  {entry.description}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {formatDateTimeId(entry.transactionDate)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <span
                  className={
                    entry.direction === "income"
                      ? "text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                      : "text-sm font-semibold tabular-nums text-red-600 dark:text-red-400"
                  }
                >
                  {entry.direction === "income" ? "+" : "-"}
                  {formatRupiah(entry.amount)}
                </span>

                {!entry.isSystemGenerated && (
                  <Button
                    type="button"
                    isDisabled={deletingId === entry.id}
                    onPress={() => {
                      void handleDeleteEntry(entry.id);
                    }}
                    aria-label="Hapus mutasi manual"
                    className="cursor-pointer rounded-xl border border-zinc-300 p-2 text-zinc-500 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}

          {data.entries.length === 0 && (
            <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada mutasi keuangan untuk filter yang dipilih.
            </p>
          )}
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Catat Mutasi Kas Manual"
        subtitle="Gunakan untuk biaya operasional cabang, perawatan unit, atau pemasukan non-order."
      >
        <form onSubmit={handleCreateEntry} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Cabang
              </label>
              <select
                required
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                {data.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Kategori Keuangan
              </label>
              <select
                required
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                {selectableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} (
                    {cat.direction === "income" ? "Masuk" : "Keluar"})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Nominal (Rp)
              </label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="150000"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Tanggal Transaksi
              </label>
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(event) => setTransactionDate(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Keterangan
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Mis. Ganti tempered glass & casing iPhone 15 Pro"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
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
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Mutasi"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
