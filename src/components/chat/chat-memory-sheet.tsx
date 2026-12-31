"use client";

import { RefreshCw, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId } from "@/lib/format";
import type {
  WaConversationDetailView,
  WaConversationSummaryView,
} from "@/services/whatsapp.service";

interface ChatMemorySheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  conversation: WaConversationSummaryView | null;
  onConversationUpdated: (
    detail: WaConversationDetailView,
    conversations: WaConversationSummaryView[]
  ) => void;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function ChatMemorySheet({
  isOpen,
  onOpenChange,
  conversation,
  onConversationUpdated,
  onNotify,
}: ChatMemorySheetProps) {
  const [draft, setDraft] = useState(conversation?.aiMemoryNotes ?? "");
  const [syncedKey, setSyncedKey] = useState(
    `${conversation?.id ?? 0}:${conversation?.aiMemoryNotes ?? ""}`
  );
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const currentKey = `${conversation?.id ?? 0}:${conversation?.aiMemoryNotes ?? ""}`;
  if (currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    setDraft(conversation?.aiMemoryNotes ?? "");
  }

  const busy = saving || refreshing;

  async function saveNotes(nextValue: string | null, successText: string) {
    if (!conversation) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        `/api/whatsapp/conversations/${conversation.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ aiMemoryNotes: nextValue }),
        }
      );
      const payload = (await res.json()) as {
        error?: string;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!res.ok || !payload.detail || !payload.conversations) {
        throw new Error(
          payload.error ?? "Gagal menyimpan memori konteks AI."
        );
      }
      onConversationUpdated(payload.detail, payload.conversations);
      setDraft(payload.detail.conversation.aiMemoryNotes ?? "");
      onNotify("ok", successText);
      onOpenChange(false);
    } catch (error) {
      onNotify(
        "error",
        error instanceof Error
          ? error.message
          : "Gagal menyimpan memori konteks AI."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = draft.trim();
    await saveNotes(
      cleaned.length > 0 ? cleaned : null,
      "Memori konteks AI disimpan."
    );
  }

  async function handleRefreshFromChat() {
    if (!conversation) {
      return;
    }
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/whatsapp/conversations/${conversation.id}/memory`,
        {
          method: "POST",
        }
      );
      const payload = (await res.json()) as {
        error?: string;
        processedMessages?: number;
        detail?: WaConversationDetailView;
        conversations?: WaConversationSummaryView[];
      };
      if (!res.ok || !payload.detail || !payload.conversations) {
        throw new Error(
          payload.error ?? "Gagal meringkas ulang memori percakapan."
        );
      }
      onConversationUpdated(payload.detail, payload.conversations);
      setDraft(payload.detail.conversation.aiMemoryNotes ?? "");
      onNotify(
        "ok",
        `Memori konteks AI diperbarui dari ${payload.processedMessages ?? 0} pesan.`
      );
    } catch (error) {
      onNotify(
        "error",
        error instanceof Error
          ? error.message
          : "Gagal meringkas ulang memori percakapan."
      );
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <FormSheet
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!busy) {
          onOpenChange(open);
        }
      }}
      title="Memori Konteks AI"
      subtitle="Catatan ringkas fakta diskusi per kontak yang selalu dibaca AI agar chat tetap nyambung."
    >
      {conversation && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-[#f5f5f7] px-3 py-2 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-black dark:text-zinc-400">
            <span>
              {conversation.aiMemoryUpdatedAt
                ? `Terakhir diperbarui: ${formatDateTimeId(new Date(conversation.aiMemoryUpdatedAt))}`
                : "Belum ada catatan memori otomatis"}
            </span>
            <Button
              type="button"
              isDisabled={busy}
              onPress={() => void handleRefreshFromChat()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>{refreshing ? "Meringkas..." : "Ringkas Ulang"}</span>
            </Button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="chat-ai-memory-textarea"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Poin Memori Percakapan (1 baris per poin)
            </label>
            <textarea
              id="chat-ai-memory-textarea"
              rows={7}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={busy}
              placeholder={"- Minat unit: iPhone 12\n- Jadwal: siang hari\n- Bayar: cash\n- Tanya casing = tersedia"}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none focus:border-[#007aff] dark:border-zinc-700 dark:bg-black dark:text-zinc-100 dark:focus:border-[#0a84ff]"
            />
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Otomatis diperbarui setiap ada diskusi baru (maks. 12 poin). Status
              booking &amp; pembayaran tetap mengikuti data live database.
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              isDisabled={busy || !conversation.aiMemoryNotes}
              onPress={() =>
                void saveNotes(null, "Memori konteks AI dikosongkan.")
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 data-[disabled]:opacity-40 dark:bg-red-500 dark:hover:bg-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Kosongkan</span>
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                isDisabled={busy}
                onPress={() => onOpenChange(false)}
                className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                Batal
              </Button>
              <Button
                type="submit"
                isDisabled={busy}
                className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
              >
                {saving ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </FormSheet>
  );
}
