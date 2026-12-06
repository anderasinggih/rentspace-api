"use client";

import { Plus, UserRound } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { CustomerProfileSheet } from "@/components/shared/customer-profile-sheet";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatRupiah } from "@/lib/format";

export interface CustomerRowDto {
  id: number;
  fullNameKtp: string;
  address: string;
  email: string;
  phone: string;
  nik: string | null;
  notes: string | null;
  status: "active" | "vip" | "blacklisted";
  orderCount: number;
  totalSpent: number;
}

interface CustomersWorkspaceProps {
  initialCustomers: CustomerRowDto[];
}

const STATUS_LABELS: Record<CustomerRowDto["status"], string> = {
  active: "Aktif",
  vip: "VIP",
  blacklisted: "Blacklist",
};

export function CustomersWorkspace({
  initialCustomers,
}: CustomersWorkspaceProps) {
  const [items, setItems] = useState<CustomerRowDto[]>(initialCustomers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [profileCustomerId, setProfileCustomerId] = useState<number | null>(
    null
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fullNameKtp, setFullNameKtp] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [nik, setNik] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<CustomerRowDto["status"]>("active");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const filtered = items.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      item.fullNameKtp.toLowerCase().includes(q) ||
      item.phone.includes(q) ||
      item.email.toLowerCase().includes(q) ||
      item.address.toLowerCase().includes(q)
    );
  });

  function openCreate() {
    setEditingId(null);
    setFullNameKtp("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNik("");
    setNotes("");
    setStatus("active");
    setSheetOpen(true);
  }

  function openEdit(customer: CustomerRowDto) {
    setEditingId(customer.id);
    setFullNameKtp(customer.fullNameKtp);
    setPhone(customer.phone);
    setEmail(customer.email);
    setAddress(customer.address);
    setNik(customer.nik ?? "");
    setNotes(customer.notes ?? "");
    setStatus(customer.status);
    setSheetOpen(true);
  }

  async function refresh() {
    const response = await fetch("/api/customers");
    if (!response.ok) {
      return;
    }
    const data = (await response.json()) as { items: CustomerRowDto[] };
    setItems(data.items);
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
          nik,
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

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama, 08..., email..."
              className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              <option value="all">Semua Status ({items.length})</option>
              <option value="active">Aktif</option>
              <option value="vip">VIP</option>
              <option value="blacklisted">Blacklist</option>
            </select>
          </div>

          <Button
            type="button"
            onPress={openCreate}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Penyewa</span>
          </Button>
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {filtered.map((customer) => (
            <div
              key={customer.id}
              className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <button
                type="button"
                onClick={() => setProfileCustomerId(customer.id)}
                className="min-w-0 flex-1 cursor-pointer space-y-0.5 text-left"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold hover:text-[#007aff] dark:hover:text-[#0a84ff]">
                    {customer.fullNameKtp}
                  </p>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    {STATUS_LABELS[customer.status]}
                  </span>
                </div>
                <p className="text-xs font-mono text-zinc-600 dark:text-zinc-300">
                  {customer.phone} · {customer.email}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {customer.address}
                </p>
                <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {customer.orderCount} transaksi · Total{" "}
                  {formatRupiah(customer.totalSpent)}
                  {customer.notes ? ` · ${customer.notes}` : ""}
                </p>
              </button>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  onPress={() => setProfileCustomerId(customer.id)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <UserRound className="h-3.5 w-3.5" />
                  <span>Profil</span>
                </Button>
                <Button
                  type="button"
                  onPress={() => openEdit(customer)}
                  className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  onPress={() => handleDelete(customer.id)}
                  className="cursor-pointer rounded-xl border border-zinc-300 px-3 py-1.5 text-xs text-red-600 dark:border-zinc-700 dark:text-red-400"
                >
                  Hapus
                </Button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Tidak ada data penyewa.
            </p>
          )}
        </div>
      </div>

      <CustomerProfileSheet
        isOpen={profileCustomerId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setProfileCustomerId(null);
          }
        }}
        customerId={profileCustomerId}
        context="crm"
        onDataChanged={() => {
          void refresh();
        }}
      />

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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                NIK (Opsional)
              </label>
              <input
                type="text"
                value={nik}
                onChange={(event) => setNik(event.target.value)}
                placeholder="3302..."
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Status CRM
              </label>
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as CustomerRowDto["status"])
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              >
                <option value="active">Aktif</option>
                <option value="vip">VIP</option>
                <option value="blacklisted">Blacklist</option>
              </select>
            </div>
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
