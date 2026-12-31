"use client";

import { Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";

export interface PromoScopeDto {
  id: number;
  branchId: number | null;
  unitModelId: number | null;
  branch: { id: number; name: string } | null;
  unitModel: { id: number; name: string; storageSpec: string } | null;
}

export interface PromoDto {
  id: number;
  code: string;
  name: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  minOrderAmount: number;
  minDurationHours: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  startsAt: string | Date;
  endsAt: string | Date;
  isActive: boolean;
  scopes: PromoScopeDto[];
  totalDiscountGiven: number;
  hasHistoricalUsage: boolean;
}

interface PromosWorkspaceProps {
  initialPromos: PromoDto[];
  branches: Array<{ id: number; name: string }>;
  models: Array<{ id: number; name: string; storageSpec: string }>;
  canWrite?: boolean;
}

function toLocalInputValue(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function PromosWorkspace({
  initialPromos,
  branches,
  models,
  canWrite = true,
}: PromosWorkspaceProps) {
  const [promos, setPromos] = useState<PromoDto[]>(initialPromos);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(
    "percent"
  );
  const [discountValue, setDiscountValue] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [minDurationHours, setMinDurationHours] = useState("0");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [scopeBranchId, setScopeBranchId] = useState("");
  const [scopeModelId, setScopeModelId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  function openCreate() {
    setEditingId(null);
    setCode("");
    setName("");
    setDiscountType("percent");
    setDiscountValue("");
    setMinOrderAmount("0");
    setMinDurationHours("0");
    setMaxDiscountAmount("");
    setUsageLimit("");
    setStartsAt("");
    setEndsAt("");
    setScopeBranchId("");
    setScopeModelId("");
    setIsActive(true);
    setSheetOpen(true);
  }

  function openEdit(promo: PromoDto) {
    setEditingId(promo.id);
    setCode(promo.code);
    setName(promo.name);
    setDiscountType(promo.discountType);
    setDiscountValue(String(promo.discountValue));
    setMinOrderAmount(String(promo.minOrderAmount));
    setMinDurationHours(String(promo.minDurationHours));
    setMaxDiscountAmount(
      promo.maxDiscountAmount !== null ? String(promo.maxDiscountAmount) : ""
    );
    setUsageLimit(promo.usageLimit !== null ? String(promo.usageLimit) : "");
    setStartsAt(toLocalInputValue(promo.startsAt));
    setEndsAt(toLocalInputValue(promo.endsAt));
    setScopeBranchId(
      promo.scopes[0]?.branchId ? String(promo.scopes[0].branchId) : ""
    );
    setScopeModelId(
      promo.scopes[0]?.unitModelId ? String(promo.scopes[0].unitModelId) : ""
    );
    setIsActive(promo.isActive);
    setSheetOpen(true);
  }

  async function refresh() {
    const response = await fetch("/api/promos");
    if (!response.ok) {
      return;
    }
    const data = (await response.json()) as { promos: PromoDto[] };
    setPromos(data.promos);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const scopes =
        scopeBranchId || scopeModelId
          ? [
              {
                branchId: scopeBranchId ? Number(scopeBranchId) : null,
                unitModelId: scopeModelId ? Number(scopeModelId) : null,
              },
            ]
          : [];

      const response = await fetch("/api/promos", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          code,
          name,
          discountType,
          discountValue: Number(discountValue),
          minOrderAmount: Number(minOrderAmount),
          minDurationHours: Number(minDurationHours),
          maxDiscountAmount: maxDiscountAmount ? Number(maxDiscountAmount) : null,
          usageLimit: usageLimit ? Number(usageLimit) : null,
          startsAt,
          endsAt,
          isActive,
          scopes,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage({
          type: "error",
          text: data.error ?? "Gagal menyimpan promo.",
        });
        return;
      }
      setSheetOpen(false);
      await refresh();
      setMessage({
        type: "ok",
        text: editingId
          ? "Voucher promo diperbarui (transaksi lama tetap memakai snapshot lama)."
          : "Voucher promo baru ditambahkan.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setMessage(null);
    const response = await fetch(`/api/promos?id=${id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage({
        type: "error",
        text: data.error ?? "Gagal menghapus voucher.",
      });
      return;
    }
    await refresh();
    setMessage({ type: "ok", text: "Voucher promo dihapus." });
  }

  return (
    <div className="space-y-4">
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

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">
            Daftar Voucher & Promo ({promos.length})
          </h2>
          {canWrite && (
            <Button
              type="button"
              onPress={openCreate}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Voucher</span>
            </Button>
          )}
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {promos.map((promo) => (
            <div
              key={promo.id}
              className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#007aff] dark:text-[#0a84ff]">
                    {promo.code}
                  </span>
                  <span className="text-sm font-semibold">{promo.name}</span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {promo.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
                <p className="text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                  Potongan:{" "}
                  {promo.discountType === "percent"
                    ? `${promo.discountValue}%${promo.maxDiscountAmount ? ` (maks ${formatRupiah(promo.maxDiscountAmount)})` : ""}`
                    : formatRupiah(promo.discountValue)}
                  {" · "}Min order {formatRupiah(promo.minOrderAmount)} · Min{" "}
                  {promo.minDurationHours} jam
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Periode: {formatDateTimeId(promo.startsAt)} s/d{" "}
                  {formatDateTimeId(promo.endsAt)}
                </p>
                <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  Pemakaian: {promo.usageCount}
                  {promo.usageLimit !== null ? ` / ${promo.usageLimit}` : ""} ·
                  Total diskon tersalurkan:{" "}
                  {formatRupiah(promo.totalDiscountGiven)}
                  {promo.scopes.length > 0
                    ? ` · Cakupan: ${promo.scopes
                        .map(
                          (s) =>
                            `${s.branch?.name ?? "Semua Cabang"} / ${s.unitModel?.name ?? "Semua Model"}`
                        )
                        .join(", ")}`
                    : " · Semua Cabang & Model"}
                </p>
              </div>

              {canWrite && (
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    onPress={() => openEdit(promo)}
                    className="cursor-pointer rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    isDisabled={promo.hasHistoricalUsage}
                    onPress={() => handleDelete(promo.id)}
                    className="cursor-pointer rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 data-[disabled]:opacity-40 dark:bg-red-500 dark:hover:bg-red-600"
                  >
                    Hapus
                  </Button>
                </div>
              )}
            </div>
          ))}
          {promos.length === 0 && (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada voucher promo.
            </p>
          )}
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Voucher Promo" : "Buat Voucher Promo"}
        subtitle="Voucher dikunci ke transaksi sebagai snapshot saat digunakan."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Kode Voucher
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="HEMAT20"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm font-mono uppercase dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Tipe Potongan
              </label>
              <select
                value={discountType}
                onChange={(event) =>
                  setDiscountType(event.target.value as "percent" | "fixed")
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              >
                <option value="percent">Persentase (%)</option>
                <option value="fixed">Nominal (Rp)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Nama Promo
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Diskon Weekend 20%"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Nilai Diskon ({discountType === "percent" ? "%" : "Rp"})
              </label>
              <input
                type="number"
                min={1}
                required
                value={discountValue}
                onChange={(event) => setDiscountValue(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Maks Potongan (Rp)
              </label>
              <input
                type="number"
                min={1}
                value={maxDiscountAmount}
                onChange={(event) => setMaxDiscountAmount(event.target.value)}
                placeholder="Opsional"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Min Order
              </label>
              <input
                type="number"
                min={0}
                required
                value={minOrderAmount}
                onChange={(event) => setMinOrderAmount(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Min Jam
              </label>
              <input
                type="number"
                min={0}
                required
                value={minDurationHours}
                onChange={(event) => setMinDurationHours(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Kuota
              </label>
              <input
                type="number"
                min={1}
                value={usageLimit}
                onChange={(event) => setUsageLimit(event.target.value)}
                placeholder="Bebas"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Berlaku Mulai
              </label>
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Berakhir Pada
              </label>
              <input
                type="datetime-local"
                required
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={scopeBranchId}
              onChange={(event) => setScopeBranchId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              <option value="">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={scopeModelId}
              onChange={(event) => setScopeModelId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              <option value="">Semua Model</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.storageSpec})
                </option>
              ))}
            </select>
          </div>

          <Switch
            isSelected={isActive}
            onChange={setIsActive}
            className="group inline-flex cursor-pointer items-center gap-3 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>{isActive ? "Voucher Aktif" : "Voucher Nonaktif"}</span>
          </Switch>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Voucher"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
