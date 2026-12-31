"use client";

import { Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { BranchDto, UnitDto, UnitModelDto } from "./types";

interface UnitsInventoryTabProps {
  units: UnitDto[];
  branches: BranchDto[];
  models: UnitModelDto[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "error", text: string) => void;
}

const STATUS_LABELS: Record<UnitDto["operationalStatus"], string> = {
  available: "Tersedia",
  maintenance: "Maintenance",
  retired: "Nonaktif",
};

export function UnitsInventoryTab({
  units,
  branches,
  models,
  onRefresh,
  onNotify,
}: UnitsInventoryTabProps) {
  const [filterBranchId, setFilterBranchId] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [branchId, setBranchId] = useState<string>(
    branches[0] ? String(branches[0].id) : ""
  );
  const [unitModelId, setUnitModelId] = useState<string>(
    models[0] ? String(models[0].id) : ""
  );
  const [unitCode, setUnitCode] = useState("");
  const [imei, setImei] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [color, setColor] = useState("");
  const [batteryHealth, setBatteryHealth] = useState("");
  const [conditionNotes, setConditionNotes] = useState("");
  const [operationalStatus, setOperationalStatus] =
    useState<UnitDto["operationalStatus"]>("available");
  const [saving, setSaving] = useState(false);

  const filtered = units.filter((item) => {
    if (filterBranchId !== "all" && String(item.branchId) !== filterBranchId) {
      return false;
    }
    if (filterStatus !== "all" && item.operationalStatus !== filterStatus) {
      return false;
    }
    return true;
  });

  function openCreate() {
    setEditingId(null);
    setBranchId(branches[0] ? String(branches[0].id) : "");
    setUnitModelId(models[0] ? String(models[0].id) : "");
    setUnitCode("");
    setImei("");
    setSerialNumber("");
    setColor("");
    setBatteryHealth("");
    setConditionNotes("");
    setOperationalStatus("available");
    setSheetOpen(true);
  }

  function openEdit(unit: UnitDto) {
    setEditingId(unit.id);
    setBranchId(String(unit.branchId));
    setUnitModelId(String(unit.unitModelId));
    setUnitCode(unit.unitCode);
    setImei(unit.imei ?? "");
    setSerialNumber(unit.serialNumber ?? "");
    setColor(unit.color);
    setBatteryHealth(unit.batteryHealth !== null ? String(unit.batteryHealth) : "");
    setConditionNotes(unit.conditionNotes ?? "");
    setOperationalStatus(unit.operationalStatus);
    setSheetOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/units", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          branchId: Number(branchId),
          unitModelId: Number(unitModelId),
          unitCode,
          imei,
          serialNumber,
          color,
          batteryHealth,
          conditionNotes,
          operationalStatus,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        onNotify("error", data.error ?? "Gagal menyimpan data unit.");
        return;
      }
      setSheetOpen(false);
      await onRefresh();
      onNotify(
        "ok",
        editingId ? "Data unit diperbarui." : "Unit baru berhasil ditambahkan."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    const response = await fetch(`/api/units?id=${id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menghapus unit.");
      return;
    }
    await onRefresh();
    onNotify("ok", "Unit dihapus.");
  }

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-5">
      <div className="flex flex-col gap-2.5 border-b border-zinc-200 pb-4 dark:border-zinc-800 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap gap-2">
          <select
            value={filterBranchId}
            onChange={(event) => setFilterBranchId(event.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black sm:flex-none"
          >
            <option value="all">Semua Cabang ({units.length})</option>
            {branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black sm:flex-none"
          >
            <option value="all">Semua Status</option>
            <option value="available">Tersedia</option>
            <option value="maintenance">Maintenance</option>
            <option value="retired">Nonaktif</option>
          </select>
        </div>

        <Button
          type="button"
          isDisabled={branches.length === 0 || models.length === 0}
          onPress={openCreate}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff] sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Unit</span>
        </Button>
      </div>

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {filtered.map((unit) => (
          <div
            key={unit.id}
            className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold">
                  {unit.unitCode}
                </span>
                <span className="text-sm font-medium">
                  {unit.unitModel.name} ({unit.unitModel.storageSpec})
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-bold text-zinc-800 dark:text-zinc-200">
                  {unit.branch.code}
                </span>{" "}
                · {unit.color}
                {unit.batteryHealth !== null ? ` · BH ${unit.batteryHealth}%` : ""}
                {unit.imei ? ` · IMEI ${unit.imei}` : ""}
              </p>
              {unit.conditionNotes && (
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {unit.conditionNotes}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="px-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                {STATUS_LABELS[unit.operationalStatus]}
              </span>
              <Button
                type="button"
                onPress={() => openEdit(unit)}
                className="cursor-pointer rounded-xl bg-zinc-200/85 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300/80 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                Edit
              </Button>
              <Button
                type="button"
                onPress={() => handleDelete(unit.id)}
                className="cursor-pointer rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
              >
                Hapus
              </Button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Tidak ada unit yang sesuai filter.
          </p>
        )}
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Unit Fisik" : "Tambah Unit Fisik"}
        subtitle="Lengkapi identitas perangkat fisik dan cabang penempatannya."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Cabang Penempatan
              </label>
              <select
                required
                value={branchId}
                onChange={(event) => setBranchId(event.target.value)}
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
                Model Perangkat
              </label>
              <select
                required
                value={unitModelId}
                onChange={(event) => setUnitModelId(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.brand} {m.name} ({m.storageSpec})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Kode Unit
              </label>
              <input
                type="text"
                required
                value={unitCode}
                onChange={(event) => setUnitCode(event.target.value)}
                placeholder="IP15P-PWT-02"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Warna
              </label>
              <input
                type="text"
                required
                value={color}
                onChange={(event) => setColor(event.target.value)}
                placeholder="Black Titanium"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                IMEI (Opsional)
              </label>
              <input
                type="text"
                value={imei}
                onChange={(event) => setImei(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Serial Number (Opsional)
              </label>
              <input
                type="text"
                value={serialNumber}
                onChange={(event) => setSerialNumber(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Battery Health (%)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={batteryHealth}
                onChange={(event) => setBatteryHealth(event.target.value)}
                placeholder="95"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Status Operasional
              </label>
              <select
                value={operationalStatus}
                onChange={(event) =>
                  setOperationalStatus(
                    event.target.value as UnitDto["operationalStatus"]
                  )
                }
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              >
                <option value="available">Tersedia</option>
                <option value="maintenance">Maintenance</option>
                <option value="retired">Nonaktif</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Catatan Kondisi
            </label>
            <textarea
              rows={2}
              value={conditionNotes}
              onChange={(event) => setConditionNotes(event.target.value)}
              placeholder="Kondisi fisik & kelengkapan"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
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
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Unit"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
