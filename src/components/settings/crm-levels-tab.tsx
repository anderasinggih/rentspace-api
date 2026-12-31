"use client";

import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { CrmLevelRule } from "@/lib/crm-level";
import { formatRupiah } from "@/lib/format";

type CrmLevelItem = CrmLevelRule & { id: number };

interface CrmLevelsTabProps {
  levels: CrmLevelItem[];
  canWrite: boolean;
  onUpdated: (next: CrmLevelItem[]) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function CrmLevelsTab({
  levels,
  canWrite,
  onUpdated,
  onNotify,
}: CrmLevelsTabProps) {
  const [rangeFilter, setRangeFilter] = useState<
    "1-20" | "21-50" | "51-100" | "all"
  >("1-20");
  const [saving, setSaving] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [levelNumber, setLevelNumber] = useState("1");
  const [levelName, setLevelName] = useState("");
  const [minSpent, setMinSpent] = useState("100000");
  const [maxSpent, setMaxSpent] = useState("500000");
  const [isActive, setIsActive] = useState(true);
  const [generateMaxLevel, setGenerateMaxLevel] = useState("100");

  const visibleLevels = levels.filter((item) => {
    if (rangeFilter === "1-20") {
      return item.levelNumber >= 1 && item.levelNumber <= 20;
    }
    if (rangeFilter === "21-50") {
      return item.levelNumber >= 21 && item.levelNumber <= 50;
    }
    if (rangeFilter === "51-100") {
      return item.levelNumber >= 51 && item.levelNumber <= 100;
    }
    return true;
  });

  function openEdit(item: CrmLevelItem) {
    setLevelNumber(String(item.levelNumber));
    setLevelName(item.name);
    setMinSpent(String(item.minSpent));
    setMaxSpent(item.maxSpent !== null ? String(item.maxSpent) : "");
    setIsActive(item.isActive);
    setSheetOpen(true);
  }

  function openCreate() {
    const nextNum = Math.min(
      100,
      (levels[levels.length - 1]?.levelNumber ?? 0) + 1
    );
    const prevMax = levels[levels.length - 1]?.maxSpent ?? 100_000;
    setLevelNumber(String(nextNum));
    setLevelName(`Level ${nextNum}`);
    setMinSpent(String(prevMax));
    setMaxSpent(nextNum === 100 ? "" : String(prevMax + 1_000_000));
    setIsActive(true);
    setSheetOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/settings/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "level",
          levelNumber: Number(levelNumber),
          name: levelName,
          minSpent: Number(minSpent),
          maxSpent: maxSpent.trim() === "" ? null : Number(maxSpent),
          isActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        levels?: CrmLevelItem[];
      };
      if (!response.ok || !data.levels) {
        onNotify("error", data.error ?? "Gagal menyimpan level CRM.");
        return;
      }
      onUpdated(data.levels);
      setSheetOpen(false);
      onNotify("ok", `Level ${levelNumber} tersimpan.`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setSaving(true);
    try {
      const response = await fetch(`/api/settings/crm?kind=level&id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        levels?: CrmLevelItem[];
      };
      if (!response.ok || !data.levels) {
        onNotify("error", data.error ?? "Gagal menghapus level CRM.");
        return;
      }
      onUpdated(data.levels);
      onNotify("ok", "Level CRM dihapus.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerate() {
    setSaving(true);
    try {
      const response = await fetch("/api/settings/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "generate_levels",
          maxLevel: Number(generateMaxLevel),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        levels?: CrmLevelItem[];
      };
      if (!response.ok || !data.levels) {
        onNotify("error", data.error ?? "Gagal membuat kurva level.");
        return;
      }
      onUpdated(data.levels);
      onNotify(
        "ok",
        `Kurva Level 1–${generateMaxLevel} berhasil disiapkan ulang.`
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: "1-20", label: "Lv 1–20" },
                { id: "21-50", label: "Lv 21–50" },
                { id: "51-100", label: "Lv 51–100" },
                { id: "all", label: "Semua" },
              ] as const
            ).map((rng) => (
              <button
                key={rng.id}
                type="button"
                onClick={() => setRangeFilter(rng.id)}
                className={
                  rangeFilter === rng.id
                    ? "cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                }
              >
                {rng.label}
              </button>
            ))}
          </div>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-2 py-1 dark:border-zinc-800">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={generateMaxLevel}
                  onChange={(event) => setGenerateMaxLevel(event.target.value)}
                  aria-label="Jumlah maksimal level"
                  className="w-12 bg-transparent text-center text-xs tabular-nums focus:outline-none"
                />
                <Button
                  type="button"
                  isDisabled={saving}
                  onPress={() => void handleGenerate()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Kurva</span>
                </Button>
              </div>

              <Button
                type="button"
                onPress={openCreate}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white dark:bg-[#0a84ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Level</span>
              </Button>
            </div>
          )}
        </div>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {visibleLevels.map((lvl) => (
            <div
              key={lvl.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#007aff] dark:text-[#0a84ff]">
                    Lv. {lvl.levelNumber}
                  </span>
                  <span className="font-semibold">{lvl.name}</span>
                  {!lvl.isActive && (
                    <span className="text-[11px] text-zinc-400">Nonaktif</span>
                  )}
                </div>
                <p className="mt-0.5 tabular-nums text-[11px] text-zinc-500 dark:text-zinc-400">
                  {formatRupiah(lvl.minSpent)} —{" "}
                  {lvl.maxSpent !== null
                    ? formatRupiah(lvl.maxSpent)
                    : "Tak terbatas"}
                </p>
              </div>

              {canWrite && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    onPress={() => openEdit(lvl)}
                    aria-label={`Edit ${lvl.name}`}
                    className="cursor-pointer rounded-lg bg-zinc-200 p-1.5 text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    isDisabled={saving}
                    onPress={() => void handleDelete(lvl.id)}
                    aria-label={`Hapus ${lvl.name}`}
                    className="cursor-pointer rounded-lg bg-red-600 p-1.5 text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          ))}
          {visibleLevels.length === 0 && (
            <p className="px-4 py-8 text-center text-xs text-zinc-500">
              Tidak ada level di rentang ini.
            </p>
          )}
        </div>
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={`Atur Level ${levelNumber}`}
        subtitle="Rentang total transaksi dibayar (Rp) harus berurutan dan tidak bertabrakan."
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">
                Nomor Level (1–100)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={levelNumber}
                onChange={(event) => setLevelNumber(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Nama Level</label>
              <input
                type="text"
                required
                value={levelName}
                onChange={(event) => setLevelName(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">
                Min Transaksi (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={minSpent}
                onChange={(event) => setMinSpent(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">
                Maks Transaksi (Kosong = Tanpa Batas)
              </label>
              <input
                type="number"
                min={0}
                value={maxSpent}
                onChange={(event) => setMaxSpent(event.target.value)}
                placeholder="Tak terbatas"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            <span>Level aktif</span>
          </label>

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
              {saving ? "Menyimpan..." : "Simpan Level"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </>
  );
}
