"use client";

import {
  MessageCircle,
  Pencil,
  Pin,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { CustomerAvatar } from "@/components/shared/customer-avatar";
import { FormSheet } from "@/components/ui/form-sheet";
import type { CustomersSummaryDto } from "@/services/customer.service";
import {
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

const STATUS_TEXT_TONE: Record<CrmStatusTone, string> = {
  zinc: "text-zinc-500 dark:text-zinc-400",
  emerald: "text-emerald-600 dark:text-emerald-400",
  amber: "text-amber-600 dark:text-amber-400",
  red: "text-red-600 dark:text-red-400",
  blue: "text-[#007aff] dark:text-[#0a84ff]",
  violet: "text-violet-600 dark:text-violet-400",
};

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
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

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
    setConfirmDeleteId(null);
    const response = await fetch(`/api/customers?id=${id}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage({
        type: "error",
        text: data.error ?? "Gagal menghapus pelanggan.",
      });
      return;
    }
    await refresh();
    setMessage({ type: "ok", text: "Data pelanggan dihapus." });
  }

  const activeExtraFilterCount =
    (purposeFilter !== "all" ? 1 : 0) +
    (levelFilter !== "all" ? 1 : 0) +
    (labelFilter !== "all" ? 1 : 0) +
    (sortBy !== "latest" ? 1 : 0);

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

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200/90 pb-3.5 dark:border-zinc-800/90">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <span className="text-zinc-500 dark:text-zinc-400">
            Pelanggan{" "}
            <strong className="font-bold tabular-nums text-zinc-950 dark:text-white">
              {items.length}
            </strong>
          </span>
          <span className="text-zinc-500 dark:text-zinc-400">
            VIP{" "}
            <strong className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {totalVip}
            </strong>
          </span>
          <span className="text-zinc-500 dark:text-zinc-400">
            Total Masuk{" "}
            <strong className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatRupiah(totalRevenue)}
            </strong>
          </span>
          {totalUnpaid > 0 && (
            <span className="text-zinc-500 dark:text-zinc-400">
              Sisa Tagihan{" "}
              <strong className="font-bold tabular-nums text-red-600 dark:text-red-400">
                {formatRupiah(totalUnpaid)}
              </strong>
            </span>
          )}
        </div>

        {canWrite && (
          <Button
            type="button"
            onPress={openCreate}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Pelanggan Baru</span>
          </Button>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama, 08..., kode..."
            className="h-9 w-full rounded-xl bg-zinc-200/75 px-3 text-xs text-zinc-900 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-[#007aff] dark:bg-zinc-900 dark:text-zinc-100 dark:focus:ring-[#0a84ff] sm:w-56"
          />

          <select
            aria-label="Filter status pelanggan"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="h-9 cursor-pointer rounded-xl bg-zinc-200/80 px-3 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="all">Semua Status ({items.length})</option>
            {initialStatuses.map((st) => (
              <option key={st.code} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowMoreFilters((prev) => !prev)}
            className={
              showMoreFilters || activeExtraFilterCount > 0
                ? "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-200/85 px-3 text-xs font-semibold text-zinc-900 hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            }
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              Filter{activeExtraFilterCount > 0 ? ` (${activeExtraFilterCount})` : ""}
            </span>
          </button>
        </div>

        {showMoreFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800/80">
            <select
              aria-label="Filter tujuan sewa utama"
              value={purposeFilter}
              onChange={(event) => setPurposeFilter(event.target.value)}
              className="h-8 cursor-pointer rounded-xl bg-zinc-200/80 px-2.5 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Semua Tujuan</option>
              {initialPurposes.map((purpose) => (
                <option key={purpose.code} value={purpose.code}>
                  {purpose.label}
                </option>
              ))}
              <option value="__untagged__">Belum Dikategorikan</option>
            </select>

            <select
              aria-label="Filter level pelanggan"
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value)}
              className="h-8 cursor-pointer rounded-xl bg-zinc-200/80 px-2.5 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Semua Level</option>
              <option value="leveled">Berlevel ({totalVip})</option>
              <option value="unleveled">Belum Berlevel</option>
            </select>

            {initialLabels.length > 0 && (
              <select
                aria-label="Filter grup WhatsApp"
                value={labelFilter}
                onChange={(event) => setLabelFilter(event.target.value)}
                className="h-8 cursor-pointer rounded-xl bg-zinc-200/80 px-2.5 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="all">Semua Grup</option>
                {initialLabels.map((lbl) => (
                  <option key={lbl.id} value={lbl.id}>
                    {lbl.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Urutkan pelanggan"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="h-8 cursor-pointer rounded-xl bg-zinc-200/80 px-2.5 text-xs font-semibold text-zinc-900 outline-none dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="latest">Terbaru</option>
              <option value="level">Level Tertinggi</option>
              <option value="spent">Belanja Tertinggi</option>
              <option value="orders">Order Terbanyak</option>
              <option value="name">Nama A-Z</option>
            </select>
          </div>
        )}
      </div>

      <div className="divide-y divide-zinc-200/90 border-t border-zinc-200/90 dark:divide-zinc-800/90 dark:border-zinc-800/90">
        {filtered.map((customer) => (
          <div
            key={customer.id}
            onClick={() => router.push(getCustomerProfileHref(customer.phone))}
            className="flex cursor-pointer flex-col gap-2.5 py-3.5 transition-opacity hover:opacity-90 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              <CustomerAvatar
                name={customer.fullNameKtp}
                avatarUrl={customer.avatarUrl}
                size="sm"
              />
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-baseline gap-2">
                  {customer.isPinned && (
                    <Pin className="h-3 w-3 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                  )}
                  <span className="truncate text-sm font-semibold text-zinc-950 dark:text-white">
                    {customer.fullNameKtp}
                  </span>
                  {customer.level.levelNumber !== null && (
                    <span className="text-xs font-semibold text-[#007aff] dark:text-[#0a84ff]">
                      Lv.{customer.level.levelNumber}
                    </span>
                  )}
                  {customer.status !== defaultStatusCode && (
                    <span
                      className={`text-xs font-semibold ${STATUS_TEXT_TONE[customer.statusMeta.colorTone]}`}
                    >
                      {customer.statusMeta.label}
                    </span>
                  )}
                  {customer.primaryPurpose && (
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      · {customer.primaryPurpose.label}
                    </span>
                  )}
                </div>

                <p className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {customer.phone} · {customer.orderCount} order (
                  {customer.completedCount} selesai)
                  {customer.lastOrder
                    ? ` · Terakhir ${formatDateTimeId(customer.lastOrder.startAt)}`
                    : ""}
                </p>

                {customer.labels.length > 0 && (
                  <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {customer.labels.map((lbl) => lbl.name).join(" · ")}
                  </p>
                )}
              </div>
            </div>

            <div
              className="flex shrink-0 items-center justify-between gap-4 sm:justify-end"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="text-left tabular-nums sm:text-right">
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(customer.totalSpent)}
                </p>
                {customer.unpaidAmount > 0 && (
                  <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    Sisa {formatRupiah(customer.unpaidAmount)}
                  </p>
                )}
              </div>

              {confirmDeleteId === customer.id ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    onPress={() => setConfirmDeleteId(null)}
                    className="h-8 cursor-pointer rounded-xl bg-zinc-200 px-2.5 text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    onPress={() => void handleDelete(customer.id)}
                    className="h-8 cursor-pointer rounded-xl bg-red-600 px-2.5 text-xs font-semibold text-white"
                  >
                    Hapus
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  {customer.conversationId && (
                    <Link
                      href={getChatThreadHref({
                        phone: customer.conversationPhone ?? customer.phone,
                        waJid: customer.conversationWaJid ?? "",
                      })}
                      aria-label={`Buka chat ${customer.fullNameKtp}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-200/85 text-[#007aff] transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-[#0a84ff] dark:hover:bg-zinc-700"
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
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-zinc-200/85 text-zinc-700 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        onPress={() => setConfirmDeleteId(customer.id)}
                        aria-label={`Hapus ${customer.fullNameKtp}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-red-600/12 text-red-600 transition-colors hover:bg-red-600 hover:text-white dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Tidak ada data pelanggan yang sesuai filter.
          </p>
        )}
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
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Pelanggan"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
