"use client";

import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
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
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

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

  const selectedOrder =
    orders.find((order) => order.id === selectedOrderId) ?? null;

  function resetForm() {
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
  }

  function startEdit(order: OrderRowDto) {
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

      const targetId = editingId ?? data.id ?? null;
      resetForm();
      await refreshOrders();
      if (targetId) {
        setSelectedOrderId(targetId);
      }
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
    <div className="space-y-5">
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

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {editingId ? "Edit Transaksi" : "Buat Transaksi Baru"}
            </h2>
            {editingId && (
              <Button
                type="button"
                onPress={resetForm}
                className="cursor-pointer text-xs text-[#007aff] dark:text-[#0a84ff]"
              >
                Batal
              </Button>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Penyewa
            </label>
            <select
              required
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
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
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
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
              Pilih Unit Cabang ({selectedUnitIds.length} dipilih)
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

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Waktu Mulai
              </label>
              <input
                type="datetime-local"
                required
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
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
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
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
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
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
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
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

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Biaya Tambahan (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={extraFeeAmount}
                onChange={(event) => setExtraFeeAmount(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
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
                  className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
                />
              </div>
            )}
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Catatan transaksi"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <Button
            type="submit"
            isDisabled={saving || selectedUnitIds.length === 0}
            className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2.5 text-sm font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            {saving
              ? "Menyimpan..."
              : editingId
                ? "Simpan Perubahan Transaksi"
                : "Buat Transaksi"}
          </Button>
        </form>

        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                Daftar Transaksi ({filteredOrders.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari kode, nama, 08..."
                  className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-black"
                />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-black"
                >
                  <option value="all">Semua Status</option>
                  {statuses.map((st) => (
                    <option key={st.id} value={st.code}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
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

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      onPress={() => startEdit(order)}
                      className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium dark:border-zinc-700"
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      onPress={() => setSelectedOrderId(order.id)}
                      className="cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                    >
                      Proses
                    </Button>
                  </div>
                </div>
              ))}
              {filteredOrders.length === 0 && (
                <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  Belum ada transaksi yang sesuai filter.
                </p>
              )}
            </div>
          </div>

          {selectedOrder && (
            <OrderProcessPanel
              order={selectedOrder}
              paymentMethods={paymentMethods}
              onRefresh={refreshOrders}
              onNotify={(type, text) => setMessage({ type, text })}
              onEditOrder={startEdit}
              onClose={() => setSelectedOrderId(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
