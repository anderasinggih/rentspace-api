"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import {
  CRM_STATUS_TONE_BADGE,
  type CrmStatusItem,
  type CrmStatusTone,
} from "@/lib/crm-level";

const TONE_OPTIONS: Array<{ value: CrmStatusTone; label: string }> = [
  { value: "zinc", label: "Netral" },
  { value: "blue", label: "Biru" },
  { value: "emerald", label: "Hijau" },
  { value: "amber", label: "Kuning" },
  { value: "violet", label: "Ungu" },
  { value: "red", label: "Merah" },
];

interface CrmStatusesTabProps {
  statuses: CrmStatusItem[];
  canWrite: boolean;
  onUpdated: (next: CrmStatusItem[]) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function CrmStatusesTab({
  statuses,
  canWrite,
  onUpdated,
  onNotify,
}: CrmStatusesTabProps) {
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [tone, setTone] = useState<CrmStatusTone>("zinc");
  const [blocksBooking, setBlocksBooking] = useState(false);
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState("10");

  function openCreate() {
    setEditingId(null);
    setCode("");
    setLabel("");
    setTone("zinc");
    setBlocksBooking(false);
    setIsDefault(false);
    setIsActive(true);
    setSortOrder(String(statuses.length + 1));
    setSheetOpen(true);
  }

  function openEdit(item: CrmStatusItem) {
    setEditingId(item.id);
    setCode(item.code);
    setLabel(item.label);
    setTone(item.colorTone);
    setBlocksBooking(item.blocksBooking);
    setIsDefault(item.isDefault);
    setIsActive(item.isActive);
    setSortOrder(String(item.sortOrder));
    setSheetOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/settings/crm", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "status",
          id: editingId ?? undefined,
          code,
          label,
          colorTone: tone,
          blocksBooking,
          isDefault,
          isActive,
          sortOrder: Number(sortOrder),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        statuses?: CrmStatusItem[];
      };
      if (!response.ok || !data.statuses) {
        onNotify("error", data.error ?? "Gagal menyimpan status CRM.");
        return;
      }
      onUpdated(data.statuses);
      setSheetOpen(false);
      onNotify("ok", "Status CRM tersimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setSaving(true);
    try {
      const response = await fetch(`/api/settings/crm?kind=status&id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        statuses?: CrmStatusItem[];
      };
      if (!response.ok || !data.statuses) {
        onNotify("error", data.error ?? "Gagal menghapus status CRM.");
        return;
      }
      onUpdated(data.statuses);
      onNotify("ok", "Status CRM dihapus.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Sesuaikan daftar status penyewa dan aturan blokir booking.
          </p>
          {canWrite && (
            <Button
              type="button"
              onPress={openCreate}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Status</span>
            </Button>
          )}
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {statuses.map((st) => (
            <div
              key={st.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${CRM_STATUS_TONE_BADGE[st.colorTone]}`}
                  >
                    {st.label}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {st.code}
                  </span>
                  {st.isDefault && (
                    <span className="text-[11px] font-medium text-[#007aff] dark:text-[#0a84ff]">
                      Default
                    </span>
                  )}
                  {st.blocksBooking && (
                    <span className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      Blokir Booking
                    </span>
                  )}
                  {!st.isActive && (
                    <span className="text-[11px] text-zinc-400">Nonaktif</span>
                  )}
                </div>
              </div>

              {canWrite && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    onPress={() => openEdit(st)}
                    aria-label={`Edit status ${st.label}`}
                    className="cursor-pointer rounded-lg bg-zinc-200 p-1.5 text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {!st.isDefault && (
                    <Button
                      type="button"
                      isDisabled={saving}
                      onPress={() => void handleDelete(st.id)}
                      aria-label={`Hapus status ${st.label}`}
                      className="cursor-pointer rounded-lg bg-red-600 p-1.5 text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Status CRM" : "Tambah Status CRM"}
        subtitle="Status CRM digunakan untuk mengelompokkan dan mengontrol booking penyewa."
      >
        <form onSubmit={handleSave} className="space-y-3">
          {!editingId && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Kode Unik</label>
              <input
                type="text"
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="mis. reseller"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Label Tampilan</label>
            <input
              type="text"
              required
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="mis. Reseller / Agency"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Warna</label>
              <select
                value={tone}
                onChange={(event) =>
                  setTone(event.target.value as CrmStatusTone)
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              >
                {TONE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Urutan</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={blocksBooking}
                onChange={(event) => setBlocksBooking(event.target.checked)}
              />
              <span>Blokir penyewa ini dari membuat booking baru</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(event) => setIsDefault(event.target.checked)}
              />
              <span>Jadikan status bawaan penyewa baru</span>
            </label>
            {editingId && (
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(event) => setIsActive(event.target.checked)}
                />
                <span>Status aktif</span>
              </label>
            )}
          </div>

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
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </>
  );
}
