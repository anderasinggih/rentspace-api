"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { RentalPurposeItem } from "@/lib/rental-purpose";
import { getOrderInvoiceHref } from "@/lib/route-slugs";
import { OrderProcessPanel } from "./order-process-panel";
import type { OrderRowDto, OrderStatusDto, PaymentMethodDto } from "./types";

const ORDER_STATUS_TEXT_TONE: Record<string, string> = {
  pending: "text-amber-600 dark:text-amber-400",
  paid: "text-[#007aff] dark:text-[#0a84ff]",
  rent: "text-emerald-600 dark:text-emerald-400",
  completed: "text-zinc-500 dark:text-zinc-400",
  cancel: "text-red-600 dark:text-red-400",
};

interface OrdersWorkspaceProps {
  initialOrders: OrderRowDto[];
  statuses: OrderStatusDto[];
  paymentMethods: PaymentMethodDto[];
  customers: Array<{ id: number; fullNameKtp: string; phone: string }>;
  branches: Array<{ id: number; name: string; code?: string }>;
  units: Array<{
    id: number;
    branchId: number;
    unitCode: string;
    operationalStatus: string;
    unitModel: { name: string; storageSpec: string };
  }>;
  promos: Array<{ id: number; code: string; name: string }>;
  rentalPurposes: RentalPurposeItem[];
  initialCreateDraft?: {
    branchId: number | null;
    unitId: number | null;
    date: string | null;
  } | null;
  canWrite?: boolean;
  canProcess?: boolean;
}

function buildNextDayDateTime(dateIso: string): string {
  const d = new Date(`${dateIso}T10:00:00`);
  if (Number.isNaN(d.getTime())) {
    return "";
  }
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`;
}

function toInputDateTime(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OrdersWorkspace({
  initialOrders,
  statuses,
  paymentMethods,
  customers,
  branches,
  units,
  promos,
  rentalPurposes,
  initialCreateDraft = null,
  canWrite = true,
  canProcess = true,
}: OrdersWorkspaceProps) {
  const prefillUnit =
    initialCreateDraft?.unitId
      ? units.find(
          (u) =>
            u.id === initialCreateDraft.unitId &&
            u.operationalStatus === "available"
        ) ?? null
      : null;
  const prefillBranchId =
    prefillUnit?.branchId ??
    (initialCreateDraft?.branchId &&
    branches.some((b) => b.id === initialCreateDraft.branchId)
      ? initialCreateDraft.branchId
      : branches[0]?.id ?? null);

  const [orders, setOrders] = useState<OrderRowDto[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState("all");
  const [purposeFilter, setPurposeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [processOrderId, setProcessOrderId] = useState<number | null>(null);

  const [formOpen, setFormOpen] = useState(
    Boolean(canWrite && initialCreateDraft)
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<string>(
    customers[0] ? String(customers[0].id) : ""
  );
  const [branchId, setBranchId] = useState<string>(
    prefillBranchId ? String(prefillBranchId) : ""
  );
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>(
    prefillUnit ? [prefillUnit.id] : []
  );
  const [startAt, setStartAt] = useState(
    initialCreateDraft?.date ? `${initialCreateDraft.date}T10:00` : ""
  );
  const [endAt, setEndAt] = useState(
    initialCreateDraft?.date
      ? buildNextDayDateTime(initialCreateDraft.date)
      : ""
  );
  const [promoAction, setPromoAction] = useState<"keep" | "apply" | "remove">(
    "keep"
  );
  const [promoCode, setPromoCode] = useState("");
  const [extraFeeAmount, setExtraFeeAmount] = useState("0");
  const [penaltyAmount, setPenaltyAmount] = useState("0");
  const [rentalPurposeCode, setRentalPurposeCode] = useState("");
  const [rentalPurposeDetail, setRentalPurposeDetail] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const branchUnits = units.filter(
    (u) => String(u.branchId) === branchId && u.operationalStatus === "available"
  );

  const filteredOrders = orders.filter((order) => {
    if (statusFilter !== "all" && order.status.code !== statusFilter) {
      return false;
    }
    if (purposeFilter === "__untagged__" && order.rentalPurposeCode !== null) {
      return false;
    }
    if (
      purposeFilter !== "all" &&
      purposeFilter !== "__untagged__" &&
      order.rentalPurposeCode !== purposeFilter
    ) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      order.bookingCode.toLowerCase().includes(q) ||
      order.customer.fullNameKtp.toLowerCase().includes(q) ||
      order.customer.phone.includes(q) ||
      (order.rentalPurpose?.label ?? "").toLowerCase().includes(q) ||
      (order.rentalPurposeDetail ?? "").toLowerCase().includes(q)
    );
  });

  const processOrder =
    orders.find((order) => order.id === processOrderId) ?? null;

  function openCreate() {
    setEditingId(null);
    setCustomerId(customers[0] ? String(customers[0].id) : "");
    setBranchId(branches[0] ? String(branches[0].id) : "");
    setSelectedUnitIds([]);
    setStartAt("");
    setEndAt("");
    setPromoAction("keep");
    setPromoCode("");
    setExtraFeeAmount("0");
    setPenaltyAmount("0");
    setRentalPurposeCode("");
    setRentalPurposeDetail("");
    setNotes("");
    setFormOpen(true);
  }

  function openEdit(order: OrderRowDto) {
    setProcessOrderId(null);
    setEditingId(order.id);
    setCustomerId(String(order.customerId));
    setBranchId(String(order.branchId));
    setSelectedUnitIds(order.items.map((item) => item.unitId));
    setStartAt(toInputDateTime(order.startAt));
    setEndAt(toInputDateTime(order.endAt));
    setPromoAction("keep");
    setPromoCode(order.promoUsages[0]?.promoCodeSnapshot ?? "");
    setExtraFeeAmount(String(order.extraFeeAmount));
    setPenaltyAmount(String(order.penaltyAmount));
    setRentalPurposeCode(order.rentalPurposeCode ?? "");
    setRentalPurposeDetail(order.rentalPurposeDetail ?? "");
    setNotes(order.notes ?? "");
    setFormOpen(true);
  }

  function toggleUnit(unitId: number) {
    setSelectedUnitIds((prev) =>
      prev.includes(unitId)
        ? prev.filter((id) => id !== unitId)
        : [...prev, unitId]
    );
  }

  async function refreshOrders() {
    const response = await fetch("/api/orders");
    if (!response.ok) {
      return;
    }
    const data = (await response.json()) as { orders: OrderRowDto[] };
    setOrders(data.orders);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const response = await fetch("/api/orders", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          customerId: Number(customerId),
          branchId: Number(branchId),
          unitIds: selectedUnitIds,
          startAt,
          endAt,
          promoAction: editingId ? promoAction : promoCode ? "apply" : "keep",
          promoCode: promoCode || null,
          extraFeeAmount: Number(extraFeeAmount || 0),
          penaltyAmount: Number(penaltyAmount || 0),
          rentalPurposeCode: rentalPurposeCode || null,
          rentalPurposeDetail: rentalPurposeDetail.trim() || null,
          notes,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        id?: number;
        bookingCode?: string;
      };
      if (!response.ok) {
        setMessage({
          type: "error",
          text: data.error ?? "Gagal menyimpan transaksi.",
        });
        return;
      }

      setFormOpen(false);
      await refreshOrders();
      setMessage({
        type: "ok",
        text: editingId
          ? "Transaksi berhasil diperbarui dan tercatat di audit."
          : `Transaksi baru ${data.bookingCode} berhasil dibuat.`,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 pb-6">
      {message && (
        <p
          className={
            message.type === "error"
              ? "rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
              : "rounded-xl bg-emerald-500/12 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          }
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/90 pb-3.5 dark:border-zinc-800/90">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari kode, nama, 08..."
            className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-[#007aff] dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-[#0a84ff] sm:w-52"
          />
          <select
            aria-label="Filter status transaksi"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="all">Semua ({orders.length})</option>
            {statuses.map((st) => (
              <option key={st.id} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter tujuan sewa"
            value={purposeFilter}
            onChange={(event) => setPurposeFilter(event.target.value)}
            className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="all">Semua Tujuan</option>
            {rentalPurposes.map((purpose) => (
              <option key={purpose.code} value={purpose.code}>
                {purpose.label}
              </option>
            ))}
            <option value="__untagged__">Belum Dikategorikan</option>
          </select>
        </div>

        {canWrite && (
          <Button
            type="button"
            onPress={openCreate}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Order Baru</span>
          </Button>
        )}
      </div>

      <div className="divide-y divide-zinc-200/90 dark:divide-zinc-800/90">
        {filteredOrders.map((order) => {
          const remaining = Math.max(0, order.totalAmount - order.paidAmount);
          const isCancelled = order.status.code === "cancel";
          const branchTag = order.branch.code || order.branch.name;
          const unitLabel = order.items
            .map((i) =>
              i.unit.unitModel
                ? `${i.unit.unitModel.name} (${i.unit.unitCode})`
                : i.unit.unitCode
            )
            .join(", ");

          return (
            <div
              key={order.id}
              className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                    {order.customer.fullNameKtp}
                  </span>
                  <span
                    className={`text-xs font-semibold ${ORDER_STATUS_TEXT_TONE[order.status.code] ?? "text-zinc-500"}`}
                  >
                    {order.status.label}
                  </span>
                  {order.agreement && (
                    <a
                      href={`/api/orders/${order.id}/agreement`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                    >
                      TTD PDF
                    </a>
                  )}
                </div>

                <p className="text-xs text-zinc-600 dark:text-zinc-300">
                  <span className="font-bold text-zinc-900 dark:text-zinc-100">
                    {branchTag}
                  </span>{" "}
                  · {unitLabel}
                  {order.rentalPurpose
                    ? ` · ${order.rentalPurpose.label}${order.rentalPurposeDetail ? ` (${order.rentalPurposeDetail})` : ""}`
                    : ""}
                </p>

                <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {order.bookingCode} · {formatDateTimeId(order.startAt)} –{" "}
                  {formatDateTimeId(order.endAt)}
                  {order.promoUsages[0]
                    ? ` · Voucher ${order.promoUsages[0].promoCodeSnapshot}`
                    : ""}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                <div className="text-left sm:text-right">
                  <p
                    className={
                      isCancelled
                        ? "text-base font-bold tabular-nums text-zinc-400 line-through dark:text-zinc-500"
                        : remaining > 0
                          ? "text-base font-bold tabular-nums text-amber-600 dark:text-amber-400"
                          : "text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
                    }
                  >
                    {formatRupiah(order.totalAmount)}
                  </p>
                  {!isCancelled && (
                    <p
                      className={
                        remaining > 0
                          ? "text-[11px] font-medium tabular-nums text-red-600 dark:text-red-400"
                          : "text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {remaining > 0
                        ? `Sisa ${formatRupiah(remaining)}`
                        : "Lunas"}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={getOrderInvoiceHref(order.bookingCode)}
                    className="inline-flex h-8 items-center rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    Invoice
                  </Link>
                  {canProcess && (
                    <Button
                      type="button"
                      onPress={() => setProcessOrderId(order.id)}
                      className="h-8 cursor-pointer rounded-xl bg-zinc-900 px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
                    >
                      Proses
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {filteredOrders.length === 0 && (
          <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada transaksi yang sesuai filter.
          </p>
        )}
      </div>

      <FormSheet
        isOpen={formOpen}
        onOpenChange={setFormOpen}
        title={editingId ? "Edit Transaksi" : "Order Baru"}
        subtitle="Pilih penyewa, cabang, unit, dan jadwal sewa."
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Penyewa
            </label>
            <select
              required
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullNameKtp} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Cabang
            </label>
            <select
              required
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setSelectedUnitIds([]);
              }}
              className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Unit ({selectedUnitIds.length} dipilih)
            </label>
            <div className="max-h-32 overflow-y-auto rounded-lg border border-zinc-300 bg-[#f5f5f7] p-1.5 space-y-0.5 dark:border-zinc-700 dark:bg-black">
              {branchUnits.map((u) => (
                <label
                  key={u.id}
                  className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                >
                  <input
                    type="checkbox"
                    checked={selectedUnitIds.includes(u.id)}
                    onChange={() => toggleUnit(u.id)}
                    className="shrink-0"
                  />
                  <span className="shrink-0 font-mono font-semibold">
                    {u.unitCode}
                  </span>
                  <span className="min-w-0 truncate text-zinc-600 dark:text-zinc-300">
                    {u.unitModel.name} ({u.unitModel.storageSpec})
                  </span>
                </label>
              ))}
              {branchUnits.length === 0 && (
                <p className="p-2 text-xs text-zinc-500">
                  Tidak ada unit tersedia di cabang ini.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Waktu Mulai
              </label>
              <input
                type="datetime-local"
                required
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Waktu Selesai
              </label>
              <input
                type="datetime-local"
                required
                value={endAt}
                onChange={(event) => setEndAt(event.target.value)}
                className="h-9 w-full min-w-0 max-w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          {editingId && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Voucher saat Edit
              </label>
              <select
                value={promoAction}
                onChange={(event) =>
                  setPromoAction(
                    event.target.value as "keep" | "apply" | "remove"
                  )
                }
                className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="keep">Pertahankan voucher sebelumnya</option>
                <option value="apply">Ganti / hitung ulang voucher</option>
                <option value="remove">Hapus voucher</option>
              </select>
            </div>
          )}

          {(!editingId || promoAction === "apply") && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Voucher (Opsional)
              </label>
              <select
                value={promoCode}
                onChange={(event) => setPromoCode(event.target.value)}
                className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="">Tanpa voucher</option>
                {promos.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tujuan Sewa (Opsional)
              </label>
              <select
                value={rentalPurposeCode}
                onChange={(event) => setRentalPurposeCode(event.target.value)}
                className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="">Belum ditentukan</option>
                {rentalPurposes.map((purpose) => (
                  <option key={purpose.code} value={purpose.code}>
                    {purpose.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0 space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Detail Keperluan (Opsional)
              </label>
              <input
                type="text"
                maxLength={255}
                value={rentalPurposeDetail}
                onChange={(event) => setRentalPurposeDetail(event.target.value)}
                placeholder="mis. Konser Day6 GBK"
                className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Biaya Tambahan (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={extraFeeAmount}
                onChange={(event) => setExtraFeeAmount(event.target.value)}
                className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            {editingId && (
              <div className="min-w-0 space-y-1">
                <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Denda (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={penaltyAmount}
                  onChange={(event) => setPenaltyAmount(event.target.value)}
                  className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
                />
              </div>
            )}
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Catatan transaksi"
            className="w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setFormOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving || selectedUnitIds.length === 0}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Transaksi"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={processOrder !== null}
        onOpenChange={(open) => {
          if (!open) {
            setProcessOrderId(null);
          }
        }}
        title={
          processOrder
            ? `Proses Transaksi · ${processOrder.bookingCode}`
            : "Proses Transaksi"
        }
        subtitle="Validasi pembayaran, serah terima unit, pengembalian, atau pembatalan."
      >
        {processOrder && (
          <OrderProcessPanel
            key={processOrder.id}
            order={processOrder}
            paymentMethods={paymentMethods}
            onRefresh={refreshOrders}
            onNotify={(type, text) => setMessage({ type, text })}
            onEditOrder={canWrite ? openEdit : undefined}
          />
        )}
      </FormSheet>
    </div>
  );
}
