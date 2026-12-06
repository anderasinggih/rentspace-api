"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
  WaLabelView,
} from "@/services/whatsapp.service";
import {
  getLabelDotClass,
  getLabelToneClass,
  LABEL_TONE_OPTIONS,
} from "./chat-label-utils";

interface ChatLabelsSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  labels: WaLabelView[];
  activeConversation: WaConversationSummaryView | null;
  onLabelsChange: (labels: WaLabelView[]) => void;
  onConversationUpdated: (
    detail: WaConversationDetailView | null,
    conversations: WaConversationSummaryView[]
  ) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function ChatLabelsSheet({
  isOpen,
  onOpenChange,
  labels,
  activeConversation,
  onLabelsChange,
  onConversationUpdated,
  onNotify,
}: ChatLabelsSheetProps) {
  const [newName, setNewName] = useState("");
  const [newTone, setNewTone] = useState<string>("blue");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const assignedIds = new Set(
    (activeConversation?.labels ?? []).map((item) => item.id)
  );

  async function handleToggleAssign(labelId: number) {
    if (!activeConversation) {
      return;
    }
    setBusyId(labelId);
    try {
      const nextIds = new Set(assignedIds);
      if (nextIds.has(labelId)) {
        nextIds.delete(labelId);
      } else {
        nextIds.add(labelId);
      }
      const response = await fetch(
        `/api/whatsapp/conversations/${activeConversation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ labelIds: Array.from(nextIds) }),
        }
      );
      const payload = (await response.json()) as {
        error?: string;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.detail || !payload.conversations) {
        onNotify("error", payload.error ?? "Gagal mengubah grup pelanggan.");
        return;
      }
      onConversationUpdated(payload.detail, payload.conversations);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateLabel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim()) {
      return;
    }
    setCreating(true);
    try {
      const response = await fetch("/api/whatsapp/labels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          colorTone: newTone,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        labels?: WaLabelView[];
      };
      if (!response.ok || !payload.labels) {
        onNotify("error", payload.error ?? "Gagal menambah label baru.");
        return;
      }
      onLabelsChange(payload.labels);
      setNewName("");
      onNotify("ok", "Grup/label pelanggan ditambahkan.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteLabel(labelId: number) {
    setBusyId(labelId);
    try {
      const response = await fetch(`/api/whatsapp/labels?id=${labelId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        error?: string;
        labels?: WaLabelView[];
        conversations?: WaConversationSummaryView[];
      };
      if (!response.ok || !payload.labels || !payload.conversations) {
        onNotify("error", payload.error ?? "Gagal menghapus label.");
        return;
      }
      onLabelsChange(payload.labels);
      onConversationUpdated(null, payload.conversations);
      onNotify("ok", "Label dihapus.");
    } finally {
      setBusyId(null);
    }
  }

  const activeName =
    activeConversation?.customerName ??
    activeConversation?.displayName ??
    activeConversation?.phone ??
    "";

  return (
    <FormSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Grup & Label Pelanggan"
      subtitle={
        activeConversation
          ? `Kelola tag untuk ${activeName} atau buat grup baru.`
          : "Buat dan kelola grup pelanggan untuk filter chat."
      }
    >
      <div className="space-y-5">
        {activeConversation && (
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Pasang Grup pada Chat Ini
            </p>
            <div className="flex flex-wrap gap-2">
              {labels.map((label) => {
                const selected = assignedIds.has(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    disabled={busyId === label.id}
                    onClick={() => {
                      void handleToggleAssign(label.id);
                    }}
                    className={
                      selected
                        ? `inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-opacity ${getLabelToneClass(label.colorTone)}`
                        : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 bg-transparent px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    }
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${getLabelDotClass(label.colorTone)}`}
                    />
                    <span>{label.name}</span>
                    {selected && <Check className="h-3 w-3" />}
                  </button>
                );
              })}
              {labels.length === 0 && (
                <p className="text-xs text-zinc-500">
                  Belum ada grup. Buat di bawah.
                </p>
              )}
            </div>
          </div>
        )}

        <form
          onSubmit={handleCreateLabel}
          className="space-y-3 rounded-2xl border border-zinc-200 bg-[#f5f5f7] p-3.5 dark:border-zinc-800 dark:bg-black"
        >
          <p className="text-xs font-semibold">Buat Grup / Label Baru</p>
          <input
            type="text"
            required
            maxLength={64}
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Misal: VIP, Pelanggan Kampus, Prioritas"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-[#1c1c1e]"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {LABEL_TONE_OPTIONS.map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => setNewTone(tone.id)}
                  className={
                    newTone === tone.id
                      ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-900 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                      : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                  }
                >
                  <span className={`h-2 w-2 rounded-full ${tone.dotClass}`} />
                  <span>{tone.label}</span>
                </button>
              ))}
            </div>

            <Button
              type="submit"
              isDisabled={creating || !newName.trim()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creating ? "..." : "Tambah"}</span>
            </Button>
          </div>
        </form>

        {labels.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Daftar Grup Tersedia
            </p>
            <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {labels.map((label) => (
                <div
                  key={label.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${getLabelDotClass(label.colorTone)}`}
                    />
                    <span className="font-medium">{label.name}</span>
                  </div>
                  <Button
                    type="button"
                    isDisabled={busyId === label.id}
                    onPress={() => {
                      void handleDeleteLabel(label.id);
                    }}
                    aria-label={`Hapus ${label.name}`}
                    className="cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </FormSheet>
  );
}
