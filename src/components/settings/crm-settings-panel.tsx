"use client";

import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import {
  CRM_STATUS_TONE_BADGE,
  type CrmLevelRule,
  type CrmStatusItem,
  type CrmStatusTone,
} from "@/lib/crm-level";
import { formatRupiah } from "@/lib/format";
import type { RentalPurposeItem } from "@/lib/rental-purpose";

interface CrmSettingsPanelProps {
  initialStatuses: CrmStatusItem[];
  initialLevels: Array<CrmLevelRule & { id: number }>;
  initialPurposes: RentalPurposeItem[];
  canWrite: boolean;
}

const TONE_OPTIONS: Array<{ value: CrmStatusTone; label: string }> = [
  { value: "zinc", label: "Netral" },
  { value: "blue", label: "Biru" },
  { value: "emerald", label: "Hijau" },
  { value: "amber", label: "Kuning" },
  { value: "violet", label: "Ungu" },
  { value: "red", label: "Merah" },
];

export function CrmSettingsPanel({
  initialStatuses,
  initialLevels,
  initialPurposes,
  canWrite,
}: CrmSettingsPanelProps) {
  const [activeTab, setActiveTab] = useState<
    "levels" | "statuses" | "purposes"
  >("levels");
  const [statuses, setStatuses] = useState(initialStatuses);
  const [levels, setLevels] = useState(initialLevels);
  const [purposes, setPurposes] = useState(initialPurposes);
  const [levelRangeFilter, setLevelRangeFilter] = useState<
    "1-20" | "21-50" | "51-100" | "all"
  >("1-20");
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [editingStatusId, setEditingStatusId] = useState<number | null>(null);
  const [statusCode, setStatusCode] = useState("");
  const [statusLabel, setStatusLabel] = useState("");
  const [statusTone, setStatusTone] = useState<CrmStatusTone>("zinc");
  const [statusBlocksBooking, setStatusBlocksBooking] = useState(false);
  const [statusIsDefault, setStatusIsDefault] = useState(false);
  const [statusIsActive, setStatusIsActive] = useState(true);
  const [statusSortOrder, setStatusSortOrder] = useState("10");

  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  const [levelNumber, setLevelNumber] = useState("1");
  const [levelName, setLevelName] = useState("");
  const [levelMinSpent, setLevelMinSpent] = useState("100000");
  const [levelMaxSpent, setLevelMaxSpent] = useState("500000");
  const [levelIsActive, setLevelIsActive] = useState(true);
  const [generateMaxLevel, setGenerateMaxLevel] = useState("100");

  const [purposeSheetOpen, setPurposeSheetOpen] = useState(false);
  const [editingPurposeId, setEditingPurposeId] = useState<number | null>(null);
  const [purposeCode, setPurposeCode] = useState("");
  const [purposeLabel, setPurposeLabel] = useState("");
  const [purposeTone, setPurposeTone] = useState<CrmStatusTone>("blue");
  const [purposeAiHint, setPurposeAiHint] = useState("");
  const [purposeSortOrder, setPurposeSortOrder] = useState("10");
  const [purposeIsActive, setPurposeIsActive] = useState(true);

  const visibleLevels = levels.filter((item) => {
    if (levelRangeFilter === "1-20") {
      return item.levelNumber >= 1 && item.levelNumber <= 20;
    }
    if (levelRangeFilter === "21-50") {
      return item.levelNumber >= 21 && item.levelNumber <= 50;
    }
    if (levelRangeFilter === "51-100") {
      return item.levelNumber >= 51 && item.levelNumber <= 100;
    }
    return true;
  });

  function openNewStatus() {
    setEditingStatusId(null);
    setStatusCode("");
    setStatusLabel("");
    setStatusTone("zinc");
    setStatusBlocksBooking(false);
    setStatusIsDefault(false);
    setStatusIsActive(true);
    setStatusSortOrder(String(statuses.length + 1));
    setStatusSheetOpen(true);
  }

  function openEditStatus(item: CrmStatusItem) {
    setEditingStatusId(item.id);
    setStatusCode(item.code);
    setStatusLabel(item.label);
    setStatusTone(item.colorTone);
    setStatusBlocksBooking(item.blocksBooking);
    setStatusIsDefault(item.isDefault);
    setStatusIsActive(item.isActive);
    setStatusSortOrder(String(item.sortOrder));
    setStatusSheetOpen(true);
  }

  function openEditLevel(item: CrmLevelRule & { id: number }) {
    setLevelNumber(String(item.levelNumber));
    setLevelName(item.name);
    setLevelMinSpent(String(item.minSpent));
    setLevelMaxSpent(item.maxSpent !== null ? String(item.maxSpent) : "");
    setLevelIsActive(item.isActive);
    setLevelSheetOpen(true);
  }

  function openNewLevel() {
    const nextNum = Math.min(
      100,
      (levels[levels.length - 1]?.levelNumber ?? 0) + 1
    );
    const prevMax = levels[levels.length - 1]?.maxSpent ?? 100_000;
    setLevelNumber(String(nextNum));
    setLevelName(`Level ${nextNum}`);
    setLevelMinSpent(String(prevMax));
    setLevelMaxSpent(nextNum === 100 ? "" : String(prevMax + 1_000_000));
    setLevelIsActive(true);
    setLevelSheetOpen(true);
  }

  function openNewPurpose() {
    setEditingPurposeId(null);
    setPurposeCode("");
    setPurposeLabel("");
    setPurposeTone("blue");
    setPurposeAiHint("");
    setPurposeSortOrder(String(purposes.length + 1));
    setPurposeIsActive(true);
    setPurposeSheetOpen(true);
  }

  function openEditPurpose(item: RentalPurposeItem) {
    setEditingPurposeId(item.id);
    setPurposeCode(item.code);
    setPurposeLabel(item.label);
    setPurposeTone(item.colorTone);
    setPurposeAiHint(item.aiHint ?? "");
    setPurposeSortOrder(String(item.sortOrder));
    setPurposeIsActive(item.isActive);
    setPurposeSheetOpen(true);
  }

  async function handleSaveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/settings/crm", {
        method: editingStatusId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "status",
          id: editingStatusId ?? undefined,
          code: statusCode,
          label: statusLabel,
          colorTone: statusTone,
          blocksBooking: statusBlocksBooking,
          isDefault: statusIsDefault,
          isActive: statusIsActive,
          sortOrder: Number(statusSortOrder),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        statuses?: CrmStatusItem[];
        levels?: Array<CrmLevelRule & { id: number }>;
      };
      if (!response.ok || !data.statuses) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menyimpan status CRM.",
        });
        return;
      }
      setStatuses(data.statuses);
      setStatusSheetOpen(false);
      setFeedback({ type: "ok", text: "Status CRM tersimpan." });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteStatus(id: number) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/settings/crm?kind=status&id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        statuses?: CrmStatusItem[];
      };
      if (!response.ok || !data.statuses) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus status CRM.",
        });
        return;
      }
      setStatuses(data.statuses);
      setFeedback({ type: "ok", text: "Status CRM dihapus." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveLevel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/settings/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "level",
          levelNumber: Number(levelNumber),
          name: levelName,
          minSpent: Number(levelMinSpent),
          maxSpent: levelMaxSpent.trim() === "" ? null : Number(levelMaxSpent),
          isActive: levelIsActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        levels?: Array<CrmLevelRule & { id: number }>;
      };
      if (!response.ok || !data.levels) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menyimpan level CRM.",
        });
        return;
      }
      setLevels(data.levels);
      setLevelSheetOpen(false);
      setFeedback({ type: "ok", text: `Level ${levelNumber} tersimpan.` });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteLevel(id: number) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/settings/crm?kind=level&id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        levels?: Array<CrmLevelRule & { id: number }>;
      };
      if (!response.ok || !data.levels) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus level CRM.",
        });
        return;
      }
      setLevels(data.levels);
      setFeedback({ type: "ok", text: "Level CRM dihapus." });
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateLevels() {
    setSaving(true);
    setFeedback(null);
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
        levels?: Array<CrmLevelRule & { id: number }>;
      };
      if (!response.ok || !data.levels) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal membuat kurva level.",
        });
        return;
      }
      setLevels(data.levels);
      setFeedback({
        type: "ok",
        text: `Kurva Level 1–${generateMaxLevel} berhasil disiapkan ulang.`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePurpose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/settings/crm", {
        method: editingPurposeId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "purpose",
          id: editingPurposeId ?? undefined,
          code: purposeCode,
          label: purposeLabel,
          colorTone: purposeTone,
          aiHint: purposeAiHint,
          sortOrder: Number(purposeSortOrder),
          isActive: purposeIsActive,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        purposes?: RentalPurposeItem[];
      };
      if (!response.ok || !data.purposes) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menyimpan kategori tujuan sewa.",
        });
        return;
      }
      setPurposes(data.purposes);
      setPurposeSheetOpen(false);
      setFeedback({ type: "ok", text: "Kategori tujuan sewa tersimpan." });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePurpose(id: number) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/settings/crm?kind=purpose&id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        purposes?: RentalPurposeItem[];
      };
      if (!response.ok || !data.purposes) {
        setFeedback({
          type: "error",
          text: data.error ?? "Gagal menghapus kategori tujuan sewa.",
        });
        return;
      }
      setPurposes(data.purposes);
      setFeedback({ type: "ok", text: "Kategori tujuan sewa dihapus." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        <button
          type="button"
          onClick={() => setActiveTab("levels")}
          className={
            activeTab === "levels"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
          }
        >
          Peringkat Level ({levels.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("statuses")}
          className={
            activeTab === "statuses"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
          }
        >
          Status CRM ({statuses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("purposes")}
          className={
            activeTab === "purposes"
              ? "cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
          }
        >
          Tujuan Sewa ({purposes.length})
        </button>
      </div>

      {activeTab === "levels" && (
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
                  onClick={() => setLevelRangeFilter(rng.id)}
                  className={
                    levelRangeFilter === rng.id
                      ? "cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "cursor-pointer rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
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
                    onPress={() => void handleGenerateLevels()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-100 px-2 py-1 text-[11px] font-medium hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Kurva</span>
                  </Button>
                </div>

                <Button
                  type="button"
                  onPress={openNewLevel}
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
                      onPress={() => openEditLevel(lvl)}
                      aria-label={`Edit ${lvl.name}`}
                      className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      isDisabled={saving}
                      onPress={() => void handleDeleteLevel(lvl.id)}
                      aria-label={`Hapus ${lvl.name}`}
                      className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/30"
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
      )}

      {activeTab === "statuses" && (
        <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Sesuaikan daftar status penyewa dan aturan blokir booking.
            </p>
            {canWrite && (
              <Button
                type="button"
                onPress={openNewStatus}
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
                      onPress={() => openEditStatus(st)}
                      aria-label={`Edit status ${st.label}`}
                      className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {!st.isDefault && (
                      <Button
                        type="button"
                        isDisabled={saving}
                        onPress={() => void handleDeleteStatus(st.id)}
                        aria-label={`Hapus status ${st.label}`}
                        className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/30"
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
      )}

      {activeTab === "purposes" && (
        <div className="rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#1c1c1e]">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Kategori tujuan sewa dipakai untuk pengelompokan order, CRM, dan
              panduan rekomendasi Gemini AI.
            </p>
            {canWrite && (
              <Button
                type="button"
                onPress={openNewPurpose}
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
                      onPress={() => openEditPurpose(purpose)}
                      aria-label={`Edit tujuan ${purpose.label}`}
                      className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      isDisabled={saving}
                      onPress={() => void handleDeletePurpose(purpose.id)}
                      aria-label={`Hapus tujuan ${purpose.label}`}
                      className="cursor-pointer rounded-lg border border-zinc-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/30"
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
      )}

      <FormSheet
        isOpen={statusSheetOpen}
        onOpenChange={setStatusSheetOpen}
        title={editingStatusId ? "Edit Status CRM" : "Tambah Status CRM"}
        subtitle="Status CRM digunakan untuk mengelompokkan dan mengontrol booking penyewa."
      >
        <form onSubmit={handleSaveStatus} className="space-y-3">
          {!editingStatusId && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Kode Unik</label>
              <input
                type="text"
                required
                value={statusCode}
                onChange={(event) => setStatusCode(event.target.value)}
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
              value={statusLabel}
              onChange={(event) => setStatusLabel(event.target.value)}
              placeholder="mis. Reseller / Agency"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Warna</label>
              <select
                value={statusTone}
                onChange={(event) =>
                  setStatusTone(event.target.value as CrmStatusTone)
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
                value={statusSortOrder}
                onChange={(event) => setStatusSortOrder(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={statusBlocksBooking}
                onChange={(event) =>
                  setStatusBlocksBooking(event.target.checked)
                }
              />
              <span>Blokir penyewa ini dari membuat booking baru</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={statusIsDefault}
                onChange={(event) => setStatusIsDefault(event.target.checked)}
              />
              <span>Jadikan status bawaan penyewa baru</span>
            </label>
            {editingStatusId && (
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={statusIsActive}
                  onChange={(event) => setStatusIsActive(event.target.checked)}
                />
                <span>Status aktif</span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setStatusSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={levelSheetOpen}
        onOpenChange={setLevelSheetOpen}
        title={`Atur Level ${levelNumber}`}
        subtitle="Rentang total transaksi dibayar (Rp) harus berurutan dan tidak bertabrakan."
      >
        <form onSubmit={handleSaveLevel} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Nomor Level (1–100)</label>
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
              <label className="text-xs text-zinc-500">Min Transaksi (Rp)</label>
              <input
                type="number"
                min={0}
                required
                value={levelMinSpent}
                onChange={(event) => setLevelMinSpent(event.target.value)}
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
                value={levelMaxSpent}
                onChange={(event) => setLevelMaxSpent(event.target.value)}
                placeholder="Tak terbatas"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={levelIsActive}
              onChange={(event) => setLevelIsActive(event.target.checked)}
            />
            <span>Level aktif</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setLevelSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Level"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={purposeSheetOpen}
        onOpenChange={setPurposeSheetOpen}
        title={editingPurposeId ? "Edit Tujuan Sewa" : "Tambah Tujuan Sewa"}
        subtitle="Dipakai untuk grouping order, profil CRM, dan konteks rekomendasi AI."
      >
        <form onSubmit={handleSavePurpose} className="space-y-3">
          {!editingPurposeId && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Kode Unik</label>
              <input
                type="text"
                required
                value={purposeCode}
                onChange={(event) => setPurposeCode(event.target.value)}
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
              value={purposeLabel}
              onChange={(event) => setPurposeLabel(event.target.value)}
              placeholder="mis. Konser / Festival"
              className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs text-zinc-500">Warna</label>
              <select
                value={purposeTone}
                onChange={(event) =>
                  setPurposeTone(event.target.value as CrmStatusTone)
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
                value={purposeSortOrder}
                onChange={(event) => setPurposeSortOrder(event.target.value)}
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
              value={purposeAiHint}
              onChange={(event) => setPurposeAiHint(event.target.value)}
              placeholder="Jelaskan kata kunci dan unit yang cocok direkomendasikan AI untuk tujuan ini..."
              className="w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          {editingPurposeId && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={purposeIsActive}
                onChange={(event) => setPurposeIsActive(event.target.checked)}
              />
              <span>Kategori aktif</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setPurposeSheetOpen(false)}
              className="cursor-pointer rounded-xl border border-zinc-300 px-4 py-2 text-xs dark:border-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
