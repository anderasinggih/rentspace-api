"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { CRM_STATUS_TONE_BADGE, type CrmStatusTone } from "@/lib/crm-level";
import type { RentalPurposeItem } from "@/lib/rental-purpose";

const TONE_OPTIONS: Array<{ value: CrmStatusTone; label: string }> = [
  { value: "zinc", label: "Netral" },
  { value: "blue", label: "Biru" },
  { value: "emerald", label: "Hijau" },
  { value: "amber", label: "Kuning" },
  { value: "violet", label: "Ungu" },
  { value: "red", label: "Merah" },
];

interface CrmPurposesTabProps {
  purposes: RentalPurposeItem[];
  canWrite: boolean;
  onUpdated: (next: RentalPurposeItem[]) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function CrmPurposesTab({
  purposes,
  canWrite,
  onUpdated,
  onNotify,
}: CrmPurposesTabProps) {
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [tone, setTone] = useState<CrmStatusTone>("blue");
  const [aiHint, setAiHint] = useState("");
  const [sortOrder, setSortOrder] = useState("10");
  const [isActive, setIsActive] = useState(true);

  function openCreate() {
    setEditingId(null);
    setCode("");
    setLabel("");
    setTone("blue");
    setAiHint("");
    setSortOrder(String(purposes.length + 1));
    setIsActive(true);
    setSheetOpen(true);
  }

  function openEdit(item: RentalPurposeItem) {
    setEditingId(item.id);
    setCode(item.code);
    setLabel(item.label);
    setTone(item.colorTone);
    setAiHint(item.aiHint ?? "");
    setSortOrder(String(item.sortOrder));
    setIsActive(item.isActive);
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
          kind: "purpose",
          id: editingId ?? undefined,
          code,
          label,
          colorTone: tone,
          aiHint,
          sortOrder: Number(sortOrder),
          isActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        purposes?: RentalPurposeItem[];
      };
      if (!response.ok || !data.purposes) {
        onNotify("error", data.error ?? "Gagal menyimpan kategori tujuan sewa.");
        return;
      }
      onUpdated(data.purposes);
      setSheetOpen(false);
      onNotify("ok", "Kategori tujuan sewa tersimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setSaving(true);
    try {
      const response = await fetch(`/api/settings/crm?kind=purpose&id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        purposes?: RentalPurposeItem[];
      };
      if (!response.ok || !data.purposes) {
        onNotify("error", data.error ?? "Gagal menghapus kategori tujuan sewa.");
        return;
      }
      onUpdated(data.purposes);
      onNotify("ok", "Kategori tujuan sewa dihapus.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Kategori tujuan sewa dipakai untuk pengelompokan order, CRM, dan
            panduan rekomendasi Gemini AI.
          </p>
          {canWrite && (
            <Button
              type="button"
              onPress={openCreate}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Tujuan</span>
            </Button>
          )}
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {purposes.map((purpose) => (
            <div
              key={purpose.id}
              className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${CRM_STATUS_TONE_BADGE[purpose.colorTone]}`}
                  >
                    {purpose.label}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {purpose.code}
                  </span>
                  {!purpose.isActive && (
                    <span className="text-[11px] text-zinc-400">Nonaktif</span>
                  )}
                </div>
                {purpose.aiHint && (
                  <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {purpose.aiHint}
                  </p>
                )}
              </div>

              {canWrite && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    onPress={() => openEdit(purpose)}
                    aria-label={`Edit tujuan ${purpose.label}`}
                    className="cursor-pointer rounded-lg bg-zinc-200 p-1.5 text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    isDisabled={saving}
                    onPress={() => void handleDelete(purpose.id)}
                    aria-label={`Hapus tujuan ${purpose.label}`}
                    className="cursor-pointer rounded-lg bg-red-600 p-1.5 text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          ))}
          {purposes.length === 0 && (
            <p className="px-4 py-8 text-center text-xs text-zinc-500">
              Belum ada kategori tujuan sewa.
            </p>
          )}
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Tujuan Sewa" : "Tambah Tujuan Sewa"}
        subtitle="Dipakai untuk grouping order, profil CRM, dan konteks rekomendasi AI."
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
                placeholder="mis. konser"
                className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 font-mono text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">Label Tujuan</label>
            <input
              type="text"
              required
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="mis. Konser / Festival"
              className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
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
                className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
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
                className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500">
              Panduan AI (Opsional)
            </label>
            <textarea
              rows={3}
              value={aiHint}
              onChange={(event) => setAiHint(event.target.value)}
              placeholder="Jelaskan kata kunci dan unit yang cocok direkomendasikan AI untuk tujuan ini..."
              className="w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          {editingId && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
              />
              <span>Kategori aktif</span>
            </label>
          )}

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
