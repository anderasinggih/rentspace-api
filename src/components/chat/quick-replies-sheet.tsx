"use client";

import { Plus, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";

export interface QuickReplyItem {
  id: number;
  shortcut: string;
  title: string;
  content: string;
}

interface QuickRepliesSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  items: QuickReplyItem[];
  onUpdated: (items: QuickReplyItem[]) => void;
}

export function QuickRepliesSheet({
  isOpen,
  onOpenChange,
  items,
  onUpdated,
}: QuickRepliesSheetProps) {
  const [shortcut, setShortcut] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch("/api/whatsapp/quick-replies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shortcut, title, content }),
      });
      const data = (await response.json()) as {
        error?: string;
        items?: QuickReplyItem[];
      };
      if (!response.ok || !data.items) {
        setError(data.error ?? "Gagal menyimpan balasan cepat.");
        return;
      }
      onUpdated(data.items);
      setShortcut("");
      setTitle("");
      setContent("");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    setError(null);
    setDeletingId(id);
    try {
      const response = await fetch(`/api/whatsapp/quick-replies?id=${id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as {
        error?: string;
        items?: QuickReplyItem[];
      };
      if (!response.ok || !data.items) {
        setError(data.error ?? "Gagal menghapus balasan cepat.");
        return;
      }
      onUpdated(data.items);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <FormSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Balasan Cepat (/)"
      subtitle="Ketik / di kolom chat untuk memanggil template pesan ini secara instan."
    >
      <div className="space-y-4">
        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </p>
        )}

        <form onSubmit={handleSave} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              required
              autoCapitalize="none"
              autoCorrect="off"
              value={shortcut}
              onChange={(event) => setShortcut(event.target.value)}
              placeholder="Shortcut (mis. lokasi)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 font-mono text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Judul singkat"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <textarea
            rows={3}
            required
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="Isi pesan balasan cepat..."
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              isDisabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{saving ? "Menyimpan..." : "Simpan Template"}</span>
            </Button>
          </div>
        </form>

        <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-2.5 p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#007aff] dark:bg-zinc-800 dark:text-[#0a84ff]">
                    /{item.shortcut}
                  </span>
                  <span className="truncate text-xs font-medium">
                    {item.title}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[11px] text-zinc-500 dark:text-zinc-400">
                  {item.content}
                </p>
              </div>
              <Button
                type="button"
                isDisabled={deletingId === item.id}
                onPress={() => {
                  void handleDelete(item.id);
                }}
                aria-label={`Hapus /${item.shortcut}`}
                className="shrink-0 cursor-pointer rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          {items.length === 0 && (
            <p className="p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada template balasan cepat.
            </p>
          )}
        </div>
      </div>
    </FormSheet>
  );
}
