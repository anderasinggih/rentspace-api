"use client";

import { ChevronDown, ChevronUp, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import {
  calculateTierPriceForHours,
  resolveActiveTiersForBranch,
  type PricingTierInput,
} from "@/lib/pricing";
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
    unitModel: {
      name: string;
      storageSpec: string;
      pricingTiers?: PricingTierInput[];
    };
  }>;
  promos: Array<{ id: number; code: string; name: string }>;
  rentalPurposes: RentalPurposeItem[];
  initialCreateDraft?: {
    branchId: number | null;
    unitId: number | null;
    date: string | null;
  } | null;
  canWrite?: boolean;
  canWriteCustomer?: boolean;
  canProcess?: boolean;
}

function formatInputDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildNowRoundedInput(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  const rem = d.getMinutes() % 15;
  if (rem > 0) {
    d.setMinutes(d.getMinutes() + (15 - rem));
  }
  return formatInputDateTime(d);
}

function addHoursToInput(baseInput: string, hours: number): string {
  const d = new Date(baseInput);
  if (Number.isNaN(d.getTime())) {
    return "";
  }
  d.setTime(d.getTime() + hours * 3_600_000);
  return formatInputDateTime(d);
}

function buildNextDayDateTime(dateIso: string): string {
  return addHoursToInput(`${dateIso}T10:00`, 24);
}

function toInputDateTime(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return formatInputDateTime(d);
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
  canWriteCustomer = false,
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
  const [customerList, setCustomerList] = useState(customers);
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
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustEmail, setNewCustEmail] = useState("");
  const [newCustAddress, setNewCustAddress] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [newCustError, setNewCustError] = useState<string | null>(null);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [branchId, setBranchId] = useState<string>(
    prefillBranchId ? String(prefillBranchId) : ""
  );
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>(
    prefillUnit ? [prefillUnit.id] : []
  );
  const [startAt, setStartAt] = useState(() =>
    initialCreateDraft?.date
      ? `${initialCreateDraft.date}T10:00`
      : buildNowRoundedInput()
  );
  const [endAt, setEndAt] = useState(() =>
    initialCreateDraft?.date
      ? buildNextDayDateTime(initialCreateDraft.date)
      : addHoursToInput(buildNowRoundedInput(), 24)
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

  const numericBranchId = Number(branchId) || 0;
  const selectedUnits = branchUnits.filter((u) =>
    selectedUnitIds.includes(u.id)
  );
  const durationPresets = (() => {
    const sourceUnits = selectedUnits.length > 0 ? selectedUnits : branchUnits;
    const seen = new Map<number, string>();
    for (const u of sourceUnits) {
      const tiers = resolveActiveTiersForBranch(
        u.unitModel.pricingTiers ?? [],
        numericBranchId
      );
      for (const tier of tiers) {
        if (!seen.has(tier.durationHours)) {
          seen.set(
            tier.durationHours,
            tier.label?.trim() || `${tier.durationHours} Jam`
          );
        }
      }
    }
    return Array.from(seen.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([hours, label]) => ({ hours, label }));
  })();

  const liveEstimate = (() => {
    if (selectedUnits.length === 0 || !startAt || !endAt || !numericBranchId) {
      return null;
    }
    const startMs = new Date(startAt).getTime();
    const endMs = new Date(endAt).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return null;
    }
    const hours = Math.max(1, Math.ceil((endMs - startMs) / 3_600_000));
    let subtotal = 0;
    for (const u of selectedUnits) {
      try {
        const calc = calculateTierPriceForHours(
          u.unitModel.pricingTiers ?? [],
          numericBranchId,
          hours
        );
        subtotal += calc.unitPrice;
      } catch {
        return null;
      }
    }
    const extra = Math.max(0, Number(extraFeeAmount || 0));
    const penalty = Math.max(0, Number(penaltyAmount || 0));
    return {
      hours,
      total: subtotal + extra + penalty,
    };
  })();

  function applyDurationHours(hours: number) {
    const base = startAt || buildNowRoundedInput();
    if (!startAt) {
      setStartAt(base);
    }
    setEndAt(addHoursToInput(base, hours));
  }

  async function handleQuickCreateCustomer() {
    setNewCustError(null);
    setSavingCustomer(true);
    try {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullNameKtp: newCustName,
          phone: newCustPhone,
          email: newCustEmail,
          address: newCustAddress,
        }),
      });
      const payload = (await response.json()) as {
        id?: number;
        error?: string;
      };
      if (!response.ok || !payload.id) {
        setNewCustError(payload.error ?? "Gagal menambah pelanggan baru.");
        return;
      }
      const created = {
        id: payload.id,
        fullNameKtp: newCustName.trim(),
        phone: newCustPhone.trim(),
      };
      setCustomerList((prev) =>
        [...prev, created].sort((a, b) =>
          a.fullNameKtp.localeCompare(b.fullNameKtp, "id")
        )
      );
      setCustomerId(String(created.id));
      setNewCustName("");
      setNewCustPhone("");
      setNewCustEmail("");
      setNewCustAddress("");
      setShowNewCustomer(false);
    } finally {
      setSavingCustomer(false);
    }
  }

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
    const nowStart = buildNowRoundedInput();
    setEditingId(null);
    setCustomerId(customerList[0] ? String(customerList[0].id) : "");
    setShowNewCustomer(false);
    setNewCustError(null);
    setShowAdvancedFields(false);
    setBranchId(branches[0] ? String(branches[0].id) : "");
    setSelectedUnitIds([]);
    setStartAt(nowStart);
    setEndAt(addHoursToInput(nowStart, 24));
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
    setShowNewCustomer(false);
    setNewCustError(null);
    setShowAdvancedFields(
      Boolean(
        order.promoUsages[0] ||
          order.rentalPurposeCode ||
          order.extraFeeAmount > 0 ||
          order.penaltyAmount > 0 ||
          order.notes
      )
    );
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
        subtitle="Pilih pelanggan, unit, dan jadwal sewa."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Pelanggan
              </label>
              {canWriteCustomer && !editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNewCustomer((prev) => !prev);
                    setNewCustError(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#007aff] hover:underline dark:text-[#0a84ff]"
                >
                  <UserPlus className="h-3 w-3" />
                  <span>
                    {showNewCustomer ? "Batal Tambah" : "+ Pelanggan Baru"}
                  </span>
                </button>
              )}
            </div>

            {showNewCustomer ? (
              <div className="space-y-2 rounded-xl bg-zinc-200/60 p-3 dark:bg-zinc-900">
                {newCustError && (
                  <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {newCustError}
                  </p>
                )}
                <input
                  type="text"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Nama lengkap sesuai KTP"
                  className="h-9 w-full rounded-lg bg-white px-2.5 text-xs text-zinc-900 outline-none dark:bg-black dark:text-zinc-100"
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="tel"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    placeholder="No WA (08...)"
                    className="h-9 w-full rounded-lg bg-white px-2.5 text-xs tabular-nums text-zinc-900 outline-none dark:bg-black dark:text-zinc-100"
                  />
                  <input
                    type="email"
                    value={newCustEmail}
                    onChange={(e) => setNewCustEmail(e.target.value)}
                    placeholder="Email aktif"
                    className="h-9 w-full rounded-lg bg-white px-2.5 text-xs text-zinc-900 outline-none dark:bg-black dark:text-zinc-100"
                  />
                </div>
                <input
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="Alamat lengkap sesuai KTP"
                  className="h-9 w-full rounded-lg bg-white px-2.5 text-xs text-zinc-900 outline-none dark:bg-black dark:text-zinc-100"
                />
                <button
                  type="button"
                  disabled={savingCustomer}
                  onClick={() => void handleQuickCreateCustomer()}
                  className="w-full cursor-pointer rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {savingCustomer
                    ? "Menyimpan..."
                    : "Simpan & Pilih Pelanggan Ini"}
                </button>
              </div>
            ) : (
              <select
                required
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              >
                {customerList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullNameKtp} ({c.phone})
                  </option>
                ))}
              </select>
            )}
          </div>

          {branches.length > 1 && (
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
                className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code ? `${b.code} · ` : ""}
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Unit ({selectedUnitIds.length} dipilih)
            </label>
            <div className="max-h-36 space-y-0.5 overflow-y-auto rounded-xl bg-zinc-200/60 p-1.5 dark:bg-zinc-900">
              {branchUnits.map((u) => (
                <label
                  key={u.id}
                  className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-zinc-200/80 dark:hover:bg-zinc-800"
                >
                  <input
                    type="checkbox"
                    checked={selectedUnitIds.includes(u.id)}
                    onChange={() => toggleUnit(u.id)}
                    className="shrink-0"
                  />
                  <span className="shrink-0 font-semibold text-zinc-950 dark:text-white">
                    {u.unitModel.name}
                  </span>
                  <span className="min-w-0 truncate text-zinc-500 dark:text-zinc-400">
                    {u.unitCode} · {u.unitModel.storageSpec}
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

          <div className="space-y-2">
            {durationPresets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {durationPresets.map((preset) => (
                  <button
                    key={preset.hours}
                    type="button"
                    onClick={() => applyDurationHours(preset.hours)}
                    className={
                      liveEstimate?.hours === preset.hours
                        ? "cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                        : "cursor-pointer rounded-lg bg-zinc-200/85 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    }
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}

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
                  className="h-9 w-full min-w-0 max-w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
                  className="h-9 w-full min-w-0 max-w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedFields((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            {showAdvancedFields ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>Opsi Tambahan (Voucher, Tujuan, Biaya, Catatan)</span>
          </button>

          {showAdvancedFields && (
            <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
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
                    className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
                    Voucher
                  </label>
                  <select
                    value={promoCode}
                    onChange={(event) => setPromoCode(event.target.value)}
                    className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
                    Tujuan Sewa
                  </label>
                  <select
                    value={rentalPurposeCode}
                    onChange={(event) =>
                      setRentalPurposeCode(event.target.value)
                    }
                    className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
                    Detail Keperluan
                  </label>
                  <input
                    type="text"
                    maxLength={255}
                    value={rentalPurposeDetail}
                    onChange={(event) =>
                      setRentalPurposeDetail(event.target.value)
                    }
                    placeholder="mis. Konser / Liburan"
                    className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
                    className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs tabular-nums text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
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
                      className="h-9 w-full min-w-0 rounded-xl bg-zinc-200/75 px-3 text-xs tabular-nums text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                )}
              </div>

              <textarea
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Catatan transaksi"
                className="w-full rounded-xl bg-zinc-200/75 px-3 py-2 text-xs text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          )}

          {liveEstimate && (
            <div className="flex items-baseline justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Estimasi Total ({liveEstimate.hours} jam)
                {promoCode ? " · sebelum voucher" : ""}
              </span>
              <span className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatRupiah(liveEstimate.total)}
              </span>
            </div>
          )}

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
