"use client";

import {
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { CustomerAvatar } from "@/components/shared/customer-avatar";
import {
  FilterPrimaryButton,
  FilterSearchInput,
  FilterSelect,
} from "@/components/ui/filter-controls";
import { FormSheet } from "@/components/ui/form-sheet";
import type { CustomersSummaryDto } from "@/services/customer.service";
import {
  CRM_STATUS_TONE_BADGE,
  type CrmStatusItem,
  type CrmStatusTone,
  type CustomerLevelProgress,
} from "@/lib/crm-level";
import { formatDateTimeId, formatRupiah } from "@/lib/format";
import type { RentalPurposeItem } from "@/lib/rental-purpose";
import {
  getChatThreadHref,
  getCustomerProfileHref,
} from "@/lib/route-slugs";
import type { WaLabelView } from "@/services/whatsapp.service";

export interface CustomerRowDto {
  id: number;
  fullNameKtp: string;
  address: string;
  email: string;
  phone: string;
  notes: string | null;
  status: string;
  statusMeta: {
    code: string;
    label: string;
    colorTone: CrmStatusTone;
    blocksBooking: boolean;
  };
  primaryPurpose: {
    code: string;
    label: string;
    colorTone: CrmStatusTone;
  } | null;
  preferredCommunicationStyle: string | null;
  personalizationSummary: string | null;
  level: CustomerLevelProgress;
  createdAt: string;
  orderCount: number;
  completedCount: number;
  activeCount: number;
  cancelledCount: number;
  totalSpent: number;
  unpaidAmount: number;
  conversationId: number | null;
  conversationWaJid?: string | null;
  conversationPhone?: string | null;
  avatarUrl?: string | null;
  isPinned: boolean;
  chatNotes: string | null;
  labels: WaLabelView[];
  lastOrder: {
    id: number;
    bookingCode: string;
    statusCode: string;
    statusLabel: string;
    branchName: string;
    unitSummary: string;
    startAt: string;
    totalAmount: number;
  } | null;
}

interface CustomersWorkspaceProps {
  initialCustomers: CustomerRowDto[];
  initialSummary: CustomersSummaryDto;
  initialLabels: WaLabelView[];
  initialStatuses: CrmStatusItem[];
  initialPurposes: RentalPurposeItem[];
  canWrite: boolean;
}

export function CustomersWorkspace({
  initialCustomers,
  initialSummary,
  initialLabels,
  initialStatuses,
  initialPurposes,
  canWrite,
}: CustomersWorkspaceProps) {
  const defaultStatusCode =
    initialStatuses.find((st) => st.isDefault)?.code ??
    initialStatuses[0]?.code ??
    "active";
  const router = useRouter();
  const [items, setItems] = useState<CustomerRowDto[]>(initialCustomers);
  const [summary, setSummary] = useState<CustomersSummaryDto>(initialSummary);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [purposeFilter, setPurposeFilter] = useState<string>("all");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [labelFilter, setLabelFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("latest");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fullNameKtp, setFullNameKtp] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<string>(defaultStatusCode);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const totalVip = summary.leveledCount;
  const totalRevenue = summary.totalRevenue;
  const totalUnpaid = summary.totalUnpaid;

  const filtered = items
    .filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (purposeFilter === "__untagged__" && item.primaryPurpose !== null) {
        return false;
      }
      if (
        purposeFilter !== "all" &&
        purposeFilter !== "__untagged__" &&
        item.primaryPurpose?.code !== purposeFilter
      ) {
        return false;
      }
      if (levelFilter === "leveled" && item.level.levelNumber === null) {
        return false;
      }
      if (levelFilter === "unleveled" && item.level.levelNumber !== null) {
        return false;
      }
      if (labelFilter !== "all") {
        const targetLabelId = Number(labelFilter);
        if (!item.labels.some((lbl) => lbl.id === targetLabelId)) {
          return false;
        }
      }
      const q = search.trim().toLowerCase();
      if (!q) {
        return true;
      }
      return (
        item.fullNameKtp.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        item.level.levelName.toLowerCase().includes(q) ||
        item.statusMeta.label.toLowerCase().includes(q) ||
        (item.primaryPurpose?.label ?? "").toLowerCase().includes(q) ||
        (item.personalizationSummary ?? "").toLowerCase().includes(q) ||
        (item.notes ?? "").toLowerCase().includes(q) ||
        (item.chatNotes ?? "").toLowerCase().includes(q) ||
        (item.lastOrder?.bookingCode ?? "").toLowerCase().includes(q) ||
        (item.lastOrder?.unitSummary ?? "").toLowerCase().includes(q) ||
        item.labels.some((lbl) => lbl.name.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      if (sortBy === "level") {
        const lvDiff = (b.level.levelNumber ?? 0) - (a.level.levelNumber ?? 0);
        return lvDiff !== 0 ? lvDiff : b.totalSpent - a.totalSpent;
      }
      if (sortBy === "spent") {
        return b.totalSpent - a.totalSpent;
      }
      if (sortBy === "orders") {
        return b.orderCount - a.orderCount;
      }
      if (sortBy === "name") {
        return a.fullNameKtp.localeCompare(b.fullNameKtp, "id");
      }
      return b.id - a.id;
    });

  function openCreate() {
    setEditingId(null);
    setFullNameKtp("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
    setStatus(defaultStatusCode);
    setSheetOpen(true);
  }

  function openEdit(customer: CustomerRowDto) {
    setEditingId(customer.id);
    setFullNameKtp(customer.fullNameKtp);
    setPhone(customer.phone);
    setEmail(customer.email);
    setAddress(customer.address);
    setNotes(customer.notes ?? "");
    setStatus(customer.status);
    setSheetOpen(true);
  }

  async function refresh() {
    const response = await fetch("/api/customers", { cache: "no-store" });
    if (!response.ok) {
      return;
    }
    const data = (await response.json()) as {
      items: CustomerRowDto[];
      summary?: CustomersSummaryDto;
    };
    setItems(data.items);
    if (data.summary) {
      setSummary(data.summary);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const response = await fetch("/api/customers", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          fullNameKtp,
          phone,
          email,
          address,
          notes,
          status,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage({
          type: "error",
          text: data.error ?? "Gagal menyimpan data penyewa.",
        });
        return;
      }
      setSheetOpen(false);
      await refresh();
      setMessage({
        type: "ok",
        text: editingId
          ? "Data penyewa diperbarui."
          : "Penyewa baru berhasil ditambahkan.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setMessage(null);
    const response = await fetch(`/api/customers?id=${id}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage({
        type: "error",
        text: data.error ?? "Gagal menghapus penyewa.",
      });
      return;
    }
    await refresh();
    setMessage({ type: "ok", text: "Data penyewa dihapus." });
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

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:px-4">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Total Penyewa
          </p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums sm:text-lg">
            {items.length}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:px-4">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Pelanggan VIP
          </p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400 sm:text-lg">
            {totalVip}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:px-4">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Total Belanja Masuk
          </p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 sm:text-lg">
            {formatRupiah(totalRevenue)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:px-4">
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Sisa Tagihan Aktif
          </p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums sm:text-lg">
            {formatRupiah(totalUnpaid)}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800 sm:p-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <FilterSearchInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama, 08..., kode..."
              className="w-full sm:w-48"
            />

            <FilterSelect
              aria-label="Filter status CRM"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">Semua Status ({items.length})</option>
              {initialStatuses.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.label}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              aria-label="Filter tujuan sewa utama"
              value={purposeFilter}
              onChange={(event) => setPurposeFilter(event.target.value)}
            >
              <option value="all">Semua Tujuan</option>
              {initialPurposes.map((purpose) => (
                <option key={purpose.code} value={purpose.code}>
                  {purpose.label}
                </option>
              ))}
              <option value="__untagged__">Belum Dikategorikan</option>
            </FilterSelect>

            <FilterSelect
              aria-label="Filter level CRM"
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value)}
            >
              <option value="all">Semua Level</option>
              <option value="leveled">Berlevel ({totalVip})</option>
              <option value="unleveled">Belum Berlevel</option>
            </FilterSelect>

            {initialLabels.length > 0 && (
              <FilterSelect
                aria-label="Filter grup WhatsApp"
                value={labelFilter}
                onChange={(event) => setLabelFilter(event.target.value)}
              >
                <option value="all">Semua Grup</option>
                {initialLabels.map((lbl) => (
                  <option key={lbl.id} value={lbl.id}>
                    {lbl.name}
                  </option>
                ))}
              </FilterSelect>
            )}

            <FilterSelect
              aria-label="Urutkan penyewa"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="latest">Terbaru</option>
              <option value="level">Level Tertinggi</option>
              <option value="spent">Belanja Tertinggi</option>
              <option value="orders">Order Terbanyak</option>
              <option value="name">Nama A-Z</option>
            </FilterSelect>
          </div>

          {canWrite && (
            <FilterPrimaryButton onPress={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah</span>
            </FilterPrimaryButton>
          )}
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 md:hidden">
          {filtered.map((customer) => (
            <div
              key={customer.id}
              onClick={() =>
                router.push(getCustomerProfileHref(customer.phone))
              }
              className="cursor-pointer space-y-2.5 px-4 py-3.5 text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CustomerAvatar
                    name={customer.fullNameKtp}
                    avatarUrl={customer.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {customer.isPinned && (
                        <Pin className="h-3 w-3 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                      )}
                      <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                        {customer.fullNameKtp}
                      </p>
                      {customer.level.levelNumber !== null && (
                        <span className="shrink-0 font-mono text-[10px] font-semibold text-[#007aff] dark:text-[#0a84ff]">
                          Lv.{customer.level.levelNumber}
                        </span>
                      )}
                      {customer.status !== defaultStatusCode && (
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${CRM_STATUS_TONE_BADGE[customer.statusMeta.colorTone]}`}
                        >
                          {customer.statusMeta.label}
                        </span>
                      )}
                      {customer.primaryPurpose && (
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${CRM_STATUS_TONE_BADGE[customer.primaryPurpose.colorTone]}`}
                        >
                          {customer.primaryPurpose.label}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {customer.phone}
                    </p>
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-1"
                  onClick={(event) => event.stopPropagation()}
                >
                  {customer.conversationId && (
                    <Link
                      href={getChatThreadHref({
                        phone: customer.conversationPhone ?? customer.phone,
                        waJid: customer.conversationWaJid ?? "",
                      })}
                      aria-label={`Buka chat ${customer.fullNameKtp}`}
                      className="inline-flex items-center justify-center rounded-lg border border-zinc-300 p-1.5 text-[#007aff] dark:border-zinc-700 dark:text-[#0a84ff]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  {canWrite && (
                    <>
                      <Button
                        type="button"
                        onPress={() => openEdit(customer)}
                        aria-label={`Edit ${customer.fullNameKtp}`}
                        className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-zinc-300 p-1.5 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        onPress={() => {
                          void handleDelete(customer.id);
                        }}
                        aria-label={`Hapus ${customer.fullNameKtp}`}
                        className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-zinc-300 p-1.5 text-red-600 dark:border-zinc-700 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {customer.labels.length > 0 && (
                <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  Grup: {customer.labels.map((lbl) => lbl.name).join(", ")}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-2 tabular-nums dark:border-zinc-800/70">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {customer.orderCount} order · {customer.completedCount} selesai
                </span>
                <div className="text-right">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatRupiah(customer.totalSpent)}
                  </span>
                  {customer.unpaidAmount > 0 && (
                    <span className="ml-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      Sisa {formatRupiah(customer.unpaidAmount)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Tidak ada data penyewa yang sesuai filter.
            </p>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-[#f5f5f7] text-[11px] font-semibold text-zinc-500 dark:border-zinc-800 dark:bg-black/60 dark:text-zinc-400">
                <th className="px-4 py-3">Penyewa</th>
                <th className="px-4 py-3">Kontak & Alamat</th>
                <th className="px-4 py-3">Transaksi</th>
                <th className="px-4 py-3">Order Terakhir</th>
                <th className="px-4 py-3 text-right">Total Belanja</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {filtered.map((customer) => (
                <tr
                  key={customer.id}
                  onClick={() =>
                    router.push(getCustomerProfileHref(customer.phone))
                  }
                  className="cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                >
                  <td className="px-4 py-3 align-top">
                    <div className="flex items-start gap-2.5">
                      <CustomerAvatar
                        name={customer.fullNameKtp}
                        avatarUrl={customer.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {customer.isPinned && (
                            <Pin className="h-3 w-3 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                          )}
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {customer.fullNameKtp}
                          </span>
                          {customer.level.levelNumber !== null && (
                            <span className="font-mono text-[10px] font-semibold text-[#007aff] dark:text-[#0a84ff]">
                              Lv.{customer.level.levelNumber}
                            </span>
                          )}
                          {customer.status !== defaultStatusCode && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${CRM_STATUS_TONE_BADGE[customer.statusMeta.colorTone]}`}
                            >
                              {customer.statusMeta.label}
                            </span>
                          )}
                          {customer.primaryPurpose && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${CRM_STATUS_TONE_BADGE[customer.primaryPurpose.colorTone]}`}
                            >
                              {customer.primaryPurpose.label}
                            </span>
                          )}
                        </div>

                        {customer.labels.length > 0 && (
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {customer.labels.map((lbl) => lbl.name).join(" · ")}
                          </p>
                        )}

                        {(customer.chatNotes || customer.notes) && (
                          <p className="mt-0.5 line-clamp-1 max-w-xs text-[11px] text-zinc-500 dark:text-zinc-400">
                            {customer.chatNotes ?? customer.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3 align-top">
                    <p className="font-mono text-xs text-zinc-800 dark:text-zinc-200">
                      {customer.phone}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {customer.email}
                    </p>
                    <p className="mt-0.5 line-clamp-1 max-w-xs text-[11px] text-zinc-500 dark:text-zinc-400">
                      {customer.address}
                    </p>
                  </td>

                  <td className="px-4 py-3 align-top tabular-nums">
                    <p className="font-semibold">
                      {customer.orderCount} order
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {customer.completedCount} selesai · {customer.activeCount}{" "}
                      aktif
                      {customer.cancelledCount > 0
                        ? ` · ${customer.cancelledCount} batal`
                        : ""}
                    </p>
                  </td>

                  <td className="px-4 py-3 align-top">
                    {customer.lastOrder ? (
                      <div>
                        <p className="text-[11px]">
                          <span className="font-mono font-semibold">
                            {customer.lastOrder.bookingCode}
                          </span>{" "}
                          · {customer.lastOrder.statusLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-700 dark:text-zinc-300">
                          {customer.lastOrder.unitSummary}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {formatDateTimeId(customer.lastOrder.startAt)}
                        </p>
                      </div>
                    ) : (
                      <span className="text-[11px] text-zinc-400">
                        Belum ada transaksi
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-right align-top tabular-nums">
                    <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(customer.totalSpent)}
                    </p>
                    {customer.unpaidAmount > 0 && (
                      <p className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Sisa {formatRupiah(customer.unpaidAmount)}
                      </p>
                    )}
                  </td>

                  <td
                    className="px-4 py-3 text-right align-top"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {customer.conversationId && (
                        <Link
                          href={getChatThreadHref({
                            phone: customer.conversationPhone ?? customer.phone,
                            waJid: customer.conversationWaJid ?? "",
                          })}
                          aria-label={`Buka chat ${customer.fullNameKtp}`}
                          className="inline-flex items-center justify-center rounded-lg border border-zinc-300 p-1.5 text-[#007aff] hover:bg-zinc-100 dark:border-zinc-700 dark:text-[#0a84ff] dark:hover:bg-zinc-800"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </Link>
                      )}

                      {canWrite && (
                        <>
                          <Button
                            type="button"
                            onPress={() => openEdit(customer)}
                            aria-label={`Edit ${customer.fullNameKtp}`}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>

                          <Button
                            type="button"
                            onPress={() => {
                              void handleDelete(customer.id);
                            }}
                            aria-label={`Hapus ${customer.fullNameKtp}`}
                            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-zinc-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400"
                  >
                    Tidak ada data penyewa yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Data Penyewa" : "Tambah Penyewa Baru"}
        subtitle="Nama lengkap KTP, alamat, email, dan nomor telepon 08... wajib diisi."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Nama Lengkap Sesuai KTP
            </label>
            <input
              type="text"
              required
              value={fullNameKtp}
              onChange={(event) => setFullNameKtp(event.target.value)}
              placeholder="Nama sesuai KTP"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Nomor Telepon (08...)
              </label>
              <input
                type="tel"
                required
                pattern="^08[0-9]{8,13}$"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="081234567890"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Email Valid
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Alamat Lengkap
            </label>
            <textarea
              rows={2}
              required
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Alamat domisili / sesuai KTP"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Status CRM
            </label>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            >
              {initialStatuses.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Catatan Admin
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Catatan verifikasi atau preferensi"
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
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Penyewa"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
