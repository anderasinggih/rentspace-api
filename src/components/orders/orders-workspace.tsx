"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import { OrderProcessPanel } from "./order-process-panel";
import {
  ORDER_STATUS_TONE,
  type OrderRowDto,
  type OrderStatusDto,
  type PaymentMethodDto,
} from "./types";

interface OrdersWorkspaceProps {
  initialOrders: OrderRowDto[];
  statuses: OrderStatusDto[];
  paymentMethods: PaymentMethodDto[];
  customers: Array<{ id: number; fullNameKtp: string; phone: string }>;
  branches: Array<{ id: number; name: string }>;
  units: Array<{
    id: number;
    branchId: number;
    unitCode: string;
    operationalStatus: string;
    unitModel: { name: string; storageSpec: string };
  }>;
  promos: Array<{ id: number; code: string; name: string }>;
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
}: OrdersWorkspaceProps) {
  const [orders, setOrders] = useState<OrderRowDto[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [processOrderId, setProcessOrderId] = useState<number | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<string>(
    customers[0] ? String(customers[0].id) : ""
  );
  const [branchId, setBranchId] = useState<string>(
    branches[0] ? String(branches[0].id) : ""
  );
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>([]);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [promoAction, setPromoAction] = useState<"keep" | "apply" | "remove">(
    "keep"
  );
  const [promoCode, setPromoCode] = useState("");
  const [extraFeeAmount, setExtraFeeAmount] = useState("0");
  const [penaltyAmount, setPenaltyAmount] = useState("0");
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
    const q = search.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      order.bookingCode.toLowerCase().includes(q) ||
      order.customer.fullNameKtp.toLowerCase().includes(q) ||
      order.customer.phone.includes(q)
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

      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-4">
        <div className="flex flex-col gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari kode, nama, 08..."
              className="w-full min-w-0 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black sm:w-56 sm:py-1.5"
            />
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full min-w-0 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black sm:w-auto sm:px-2.5 sm:py-1.5"
            >
              <option value="all">Semua ({orders.length})</option>
              {statuses.map((st) => (
                <option key={st.id} value={st.code}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            onPress={openCreate}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white dark:bg-[#0a84ff] sm:w-auto sm:py-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Order Baru</span>
          </Button>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {filteredOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold">
                    {order.bookingCode}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${ORDER_STATUS_TONE[order.status.code] ?? "border-zinc-500/30"}`}
                  >
                    {order.status.label}
                  </span>
                  <span className="text-xs font-medium">
                    {order.customer.fullNameKtp}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {order.branch.name} ·{" "}
                  {order.items.map((i) => i.unit.unitCode).join(", ")} ·{" "}
                  {formatDateTimeId(order.startAt)} s/d{" "}
                  {formatDateTimeId(order.endAt)}
                </p>
                <p className="text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                  Total {formatRupiah(order.totalAmount)} · Dibayar{" "}
                  {formatRupiah(order.paidAmount)}
                  {order.promoUsages[0]
                    ? ` · Voucher ${order.promoUsages[0].promoCodeSnapshot} (-${formatRupiah(order.promoUsages[0].discountAmount)})`
                    : ""}
                </p>
              </div>

              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <Link
                  href={`/orders/${order.id}/invoice`}
                  className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Invoice
                </Link>
                <Button
                  type="button"
                  onPress={() => openEdit(order)}
                  className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  onPress={() => setProcessOrderId(order.id)}
                  className="cursor-pointer rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                >
                  Proses
                </Button>
              </div>
            </div>
          ))}
          {filteredOrders.length === 0 && (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada transaksi yang sesuai filter.
            </p>
          )}
        </div>
      </div>

      <FormSheet
        isOpen={formOpen}
        onOpenChange={setFormOpen}
        title={editingId ? "Edit Transaksi" : "Buat Transaksi Baru"}
        subtitle="Pilih penyewa, cabang, unit bebas bentrok, dan voucher promo."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Penyewa
            </label>
            <select
              required
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullNameKtp} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Cabang Pengambilan
            </label>
            <select
              required
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setSelectedUnitIds([]);
              }}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Pilih Unit ({selectedUnitIds.length} dipilih)
            </label>
            <div className="max-h-36 overflow-y-auto rounded-xl border border-zinc-300 bg-[#f5f5f7] p-2 space-y-1 dark:border-zinc-700 dark:bg-black">
              {branchUnits.map((u) => (
                <label
                  key={u.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                >
                  <input
                    type="checkbox"
                    checked={selectedUnitIds.includes(u.id)}
                    onChange={() => toggleUnit(u.id)}
                  />
                  <span className="font-mono font-semibold">{u.unitCode}</span>
                  <span className="truncate">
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Waktu Mulai
              </label>
              <input
                type="datetime-local"
                required
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Waktu Selesai
              </label>
              <input
                type="datetime-local"
                required
                value={endAt}
                onChange={(event) => setEndAt(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          {editingId && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Pengaturan Voucher saat Edit
              </label>
              <select
                value={promoAction}
                onChange={(event) =>
                  setPromoAction(
                    event.target.value as "keep" | "apply" | "remove"
                  )
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="keep">
                  Pertahankan Snapshot Voucher Sebelumnya
                </option>
                <option value="apply">Ganti / Hitung Ulang Voucher</option>
                <option value="remove">Hapus Voucher dari Transaksi</option>
              </select>
            </div>
          )}

          {(!editingId || promoAction === "apply") && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Voucher Promo (Opsional)
              </label>
              <select
                value={promoCode}
                onChange={(event) => setPromoCode(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="">Tanpa Voucher</option>
                {promos.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Biaya Tambahan (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={extraFeeAmount}
                onChange={(event) => setExtraFeeAmount(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            {editingId && (
              <div className="space-y-1">
                <label className="text-xs text-zinc-500 dark:text-zinc-400">
                  Denda (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={penaltyAmount}
                  onChange={(event) => setPenaltyAmount(event.target.value)}
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
                />
              </div>
            )}
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Catatan transaksi"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setFormOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving || selectedUnitIds.length === 0}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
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
            onEditOrder={openEdit}
          />
        )}
      </FormSheet>
    </div>
  );
}
