"use client";

import { Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId } from "@/lib/format";
import type { UnitDto, UnitMaintenanceDto } from "./types";

interface MaintenancesTabProps {
  units: UnitDto[];
  maintenances: UnitMaintenanceDto[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function MaintenancesTab({
  units,
  maintenances,
  onRefresh,
  onNotify,
}: MaintenancesTabProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [unitId, setUnitId] = useState<string>(
    units[0] ? String(units[0].id) : ""
  );
  const [title, setTitle] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/units/maintenances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitId: Number(unitId),
          title,
          startAt,
          endAt,
          notes,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        onNotify("error", data.error ?? "Gagal menjadwalkan maintenance.");
        return;
      }
      setTitle("");
      setStartAt("");
      setEndAt("");
      setNotes("");
      setSheetOpen(false);
      await onRefresh();
      onNotify("ok", "Jadwal maintenance ditambahkan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleResolved(row: UnitMaintenanceDto) {
    const response = await fetch("/api/units/maintenances", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, isResolved: !row.isResolved }),
    });
    if (!response.ok) {
      onNotify("error", "Gagal mengubah status maintenance.");
      return;
    }
    await onRefresh();
    onNotify("ok", "Status maintenance diperbarui.");
  }

  async function handleDelete(id: number) {
    const response = await fetch(`/api/units/maintenances?id=${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      onNotify("error", "Gagal menghapus jadwal maintenance.");
      return;
    }
    await onRefresh();
    onNotify("ok", "Jadwal maintenance dihapus.");
  }

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold">
          Riwayat & Jadwal Maintenance ({maintenances.length})
        </h2>
        <Button
          type="button"
          isDisabled={units.length === 0}
          onPress={() => setSheetOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
        >
          <Plus className="h-4 w-4" />
          <span>Jadwalkan Maintenance</span>
        </Button>
      </div>

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {maintenances.map((row) => (
          <div
            key={row.id}
            className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-sm font-medium">
                <span className="font-mono text-xs">{row.unit.unitCode}</span> ·{" "}
                {row.title}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  {row.unit.branch.code || row.unit.branch.name}
                </span>{" "}
                · {formatDateTimeId(row.startAt)} –{" "}
                {formatDateTimeId(row.endAt)}
              </p>
              {row.notes && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {row.notes}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                onPress={() => handleToggleResolved(row)}
                className="cursor-pointer rounded-xl bg-zinc-200/85 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                {row.isResolved ? "Buka Lagi" : "Selesai"}
              </Button>
              <Button
                type="button"
                onPress={() => handleDelete(row.id)}
                className="cursor-pointer rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
              >
                Hapus
              </Button>
            </div>
          </div>
        ))}
        {maintenances.length === 0 && (
          <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada jadwal maintenance unit.
          </p>
        )}
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Blokir Jadwal Maintenance"
        subtitle="Unit yang sedang maintenance otomatis diblokir pada kalender timeline."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <select
            required
            value={unitId}
            onChange={(event) => setUnitId(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.branch.code} · {u.unitCode} — {u.unitModel.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Judul (mis. Ganti Baterai / Kalibrasi)"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Mulai Maintenance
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
                Estimasi Selesai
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

          <textarea
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Catatan teknisi (opsional)"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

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
              {saving ? "Menyimpan..." : "Simpan Jadwal"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
