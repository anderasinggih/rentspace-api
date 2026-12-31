"use client";

import { Download, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { IosSpinner } from "@/components/ui/ios-spinner";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import type { FinanceOverviewData } from "@/services/finance.service";

interface FinanceWorkspaceProps {
  initialData: FinanceOverviewData;
  canWrite?: boolean;
  canExport?: boolean;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function FinanceWorkspace({
  initialData,
  canWrite = true,
  canExport = true,
}: FinanceWorkspaceProps) {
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

  const isNetNegative = data.totals.net < 0;

  return (
    <div className="space-y-6 overflow-x-clip pb-6">
      {error && (
        <p className="rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {feedback && (
        <p className="rounded-xl bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {feedback}
        </p>
      )}

      <div className="space-y-3 border-b border-zinc-200/90 pb-4 dark:border-zinc-800/90">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {data.branches.length > 1 ? (
              <select
                aria-label="Filter cabang keuangan"
                value={branchFilter}
                onChange={(event) => {
                  const next = event.target.value;
                  setBranchFilter(next);
                  void applyFilter(next, startDateFilter, endDateFilter);
                }}
                className="h-9 w-full min-w-0 cursor-pointer truncate rounded-xl bg-zinc-200/80 px-2.5 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100 sm:w-auto sm:px-3"
              >
                <option value="all">Semua Cabang</option>
                {data.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.code} · {branch.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Keuangan
              </span>
            )}
            {loadingFilter && <IosSpinner size="sm" />}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {canExport && (
              <a
                href={`/api/finance/export${buildFilterQuery()}`}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-zinc-200 px-2.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 sm:gap-1.5 sm:px-3"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </a>
            )}

            {canWrite && (
              <Button
                type="button"
                onPress={() => setSheetOpen(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff] sm:gap-1.5 sm:px-3.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Catat Kas</span>
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end">
          <div className="flex min-w-0 flex-col gap-1 overflow-hidden">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Dari
            </label>
            <input
              type="date"
              aria-label="Tanggal mulai"
              value={startDateFilter}
              onChange={(event) => {
                const nextStart = event.target.value;
                setStartDateFilter(nextStart);
                void applyFilter(branchFilter, nextStart, endDateFilter);
              }}
              className="rp-filter-control block h-9 w-full min-w-0 max-w-full appearance-none rounded-xl bg-zinc-200/75 px-2.5 text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100 sm:w-40 sm:px-3"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1 overflow-hidden">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Sampai
            </label>
            <input
              type="date"
              aria-label="Tanggal selesai"
              value={endDateFilter}
              onChange={(event) => {
                const nextEnd = event.target.value;
                setEndDateFilter(nextEnd);
                void applyFilter(branchFilter, startDateFilter, nextEnd);
              }}
              className="rp-filter-control block h-9 w-full min-w-0 max-w-full appearance-none rounded-xl bg-zinc-200/75 px-2.5 text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100 sm:w-40 sm:px-3"
            />
          </div>

          {(startDateFilter || endDateFilter) && (
            <button
              type="button"
              onClick={() => {
                setStartDateFilter("");
                setEndDateFilter("");
                void applyFilter(branchFilter, "", "");
              }}
              className="col-span-2 h-9 cursor-pointer rounded-xl bg-zinc-200 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 sm:col-span-1"
            >
              Reset Tanggal
            </button>
          )}
        </div>
      </div>

      <section className="flex flex-col justify-between gap-4 border-b border-zinc-200/90 pb-6 sm:flex-row sm:items-end dark:border-zinc-800/90">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Saldo Bersih
          </p>
          <p
            className={
              isNetNegative
                ? "mt-1 text-4xl font-bold tracking-tight tabular-nums text-red-600 sm:text-5xl dark:text-red-400"
                : "mt-1 text-4xl font-bold tracking-tight tabular-nums text-emerald-600 sm:text-5xl dark:text-emerald-400"
            }
          >
            {formatRupiah(data.totals.net)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Uang Masuk
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              +{formatRupiah(data.totals.income)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Uang Keluar
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-red-600 dark:text-red-400">
              -{formatRupiah(data.totals.expense)}
            </p>
          </div>
        </div>
      </section>

      {data.branchSummary.length > 1 && (
        <section className="space-y-2 border-b border-zinc-200/90 pb-6 dark:border-zinc-800/90">
          <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            Per Cabang
          </h2>
          <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.branchSummary.map((branch) => (
              <div
                key={branch.branchId}
                className="flex items-baseline justify-between gap-3 border-t border-zinc-200/70 pt-2.5 text-xs dark:border-zinc-800/70"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-zinc-950 dark:text-white">
                    {branch.branchCode} · {branch.branchName}
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                    +{formatRupiah(branch.income)} · -{formatRupiah(branch.expense)}
                  </p>
                </div>
                <p
                  className={
                    branch.net < 0
                      ? "shrink-0 text-sm font-bold tabular-nums text-red-600 dark:text-red-400"
                      : "shrink-0 text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {formatRupiah(branch.net)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-1">
        <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Buku Kas ({data.entries.length} mutasi)
        </h2>

        <div className="divide-y divide-zinc-200/90 border-t border-zinc-200/90 dark:divide-zinc-800/90 dark:border-zinc-800/90">
          {data.entries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-start justify-between gap-3 py-3.5 sm:items-center"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-semibold text-zinc-950 dark:text-white">
                    {entry.categoryName}
                  </span>
                  <span className="font-bold text-zinc-600 dark:text-zinc-300">
                    {entry.branchCode}
                  </span>
                  {entry.orderId && entry.bookingCode && (
                    <Link
                      href={getOrderInvoiceHref(entry.bookingCode)}
                      className="text-[11px] font-semibold text-[#007aff] hover:underline dark:text-[#0a84ff]"
                    >
                      {entry.bookingCode}
                    </Link>
                  )}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  {entry.description}
                </p>
                <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {formatDateTimeId(entry.transactionDate)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  className={
                    entry.direction === "income"
                      ? "text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
                      : "text-sm font-bold tabular-nums text-red-600 dark:text-red-400"
                  }
                >
                  {entry.direction === "income" ? "+" : "-"}
                  {formatRupiah(entry.amount)}
                </span>

                {canWrite && !entry.isSystemGenerated && (
                  <Button
                    type="button"
                    isDisabled={deletingId === entry.id}
                    onPress={() => {
                      void handleDeleteEntry(entry.id);
                    }}
                    aria-label="Hapus mutasi manual"
                    className="cursor-pointer rounded-xl bg-zinc-200/85 p-2 text-zinc-600 transition-colors hover:bg-red-600 hover:text-white dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-red-600 dark:hover:text-white"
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
      </section>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Catat Kas"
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
                    {branch.code} · {branch.name}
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
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Mutasi"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
