"use client";

import {
  Download,
  FileCode2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { ChangeEvent, FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatDateTimeId } from "@/lib/format";
import type { KnowledgeDocView } from "@/services/ai-knowledge.service";

interface KnowledgeTabProps {
  docs: KnowledgeDocView[];
  onDocsChange: (docs: KnowledgeDocView[]) => void;
  onNotify: (type: "ok" | "error", message: string) => void;
}

export function KnowledgeTab({
  docs,
  onDocsChange,
  onNotify,
}: KnowledgeTabProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<KnowledgeDocView | null>(null);
  const [title, setTitle] = useState("");
  const [contentMd, setContentMd] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importFilename, setImportFilename] = useState("");
  const [importContent, setImportContent] = useState("");
  const [replaceDocId, setReplaceDocId] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  function openCreate() {
    setEditingDoc(null);
    setTitle("");
    setContentMd("");
    setIsActive(true);
    setEditorOpen(true);
  }

  function openEdit(doc: KnowledgeDocView) {
    setEditingDoc(doc);
    setTitle(doc.title);
    setContentMd(doc.contentMd);
    setIsActive(doc.isActive);
    setEditorOpen(true);
  }

  async function handleSaveDoc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/ai/knowledge", {
        method: editingDoc ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingDoc
            ? { id: editingDoc.id, title, contentMd, isActive }
            : { title, contentMd, isActive }
        ),
      });
      const payload = (await response.json()) as {
        error?: string;
        docs?: KnowledgeDocView[];
      };
      if (!response.ok || !payload.docs) {
        onNotify("error", payload.error ?? "Gagal menyimpan dokumen .md.");
        return;
      }
      onDocsChange(payload.docs);
      setEditorOpen(false);
      onNotify(
        "ok",
        editingDoc
          ? `Dokumen "${title}" diperbarui.`
          : `Dokumen "${title}" ditambahkan.`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    if (!file.name.toLowerCase().endsWith(".md")) {
      onNotify("error", "Pilih file berekstensi .md (Markdown).");
      event.target.value = "";
      return;
    }
    const text = await file.text();
    setImportFilename(file.name);
    setImportContent(text);
    event.target.value = "";
  }

  async function handleImportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setImporting(true);
    try {
      const response = await fetch("/api/ai/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "import",
          filename: importFilename,
          contentMd: importContent,
          replaceDocId: replaceDocId ? Number(replaceDocId) : null,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        docs?: KnowledgeDocView[];
      };
      if (!response.ok || !payload.docs) {
        onNotify("error", payload.error ?? "Gagal mengimpor file .md.");
        return;
      }
      onDocsChange(payload.docs);
      setImportOpen(false);
      setImportFilename("");
      setImportContent("");
      setReplaceDocId("");
      onNotify("ok", `File "${importFilename}" berhasil diimpor.`);
    } finally {
      setImporting(false);
    }
  }

  async function handleDelete(doc: KnowledgeDocView) {
    setDeletingId(doc.id);
    try {
      const response = await fetch("/api/ai/knowledge", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: doc.id }),
      });
      const payload = (await response.json()) as {
        error?: string;
        docs?: KnowledgeDocView[];
      };
      if (!response.ok || !payload.docs) {
        onNotify("error", payload.error ?? "Gagal menghapus dokumen.");
        return;
      }
      onDocsChange(payload.docs);
      onNotify("ok", `Dokumen "${doc.title}" dihapus.`);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Dokumen Markdown aktif otomatis menjadi aturan sistem saat Gemini membalas pelanggan.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/ai/knowledge/all/export"
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Semua .md</span>
          </a>

          <Button
            type="button"
            onPress={() => setImportOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import .md</span>
          </Button>

          <Button
            type="button"
            onPress={openCreate}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
          >
            <Plus className="h-4 w-4" />
            <span>Dokumen .md Baru</span>
          </Button>
        </div>
      </div>

      <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#1c1c1e]">
        {docs.map((doc) => (
          <div
            key={doc.id}
            className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <FileCode2 className="h-4 w-4 shrink-0 text-[#007aff] dark:text-[#0a84ff]" />
                <h3 className="text-sm font-semibold">{doc.title}</h3>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  v{doc.version}
                </span>
                <span
                  className={
                    doc.isActive
                      ? "rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                      : "rounded-full bg-zinc-200 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                  }
                >
                  {doc.isActive ? "Aktif" : "Nonaktif"}
                </span>
              </div>
              <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                {doc.slug}.md · Diperbarui {formatDateTimeId(doc.updatedAt)} ·{" "}
                {doc.contentMd.length.toLocaleString("id-ID")} karakter
              </p>
              <p className="line-clamp-2 text-xs text-zinc-600 dark:text-zinc-300">
                {doc.contentMd}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <a
                href={`/api/ai/knowledge/${doc.id}/export`}
                className="inline-flex items-center gap-1 rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.md</span>
              </a>

              <Button
                type="button"
                onPress={() => openEdit(doc)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Button>

              <Button
                type="button"
                isDisabled={deletingId === doc.id}
                onPress={() => {
                  void handleDelete(doc);
                }}
                aria-label={`Hapus ${doc.title}`}
                className="cursor-pointer rounded-xl bg-red-600 p-2 text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}

        {docs.length === 0 && (
          <p className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada dokumen knowledge .md. Tambahkan atau impor file .md terlebih dahulu.
          </p>
        )}
      </div>

      <FormSheet
        isOpen={editorOpen}
        onOpenChange={setEditorOpen}
        title={
          editingDoc ? `Edit ${editingDoc.slug}.md` : "Buat Dokumen Knowledge .md"
        }
        subtitle="Tulis SOP, gaya bahasa, aturan booking, atau FAQ dalam format Markdown."
      >
        <form onSubmit={handleSaveDoc} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Judul Dokumen
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Mis. Aturan Layanan & Gaya Bahasa CS"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Konten Markdown (.md)
            </label>
            <textarea
              rows={12}
              required
              value={contentMd}
              onChange={(event) => setContentMd(event.target.value)}
              placeholder="# Aturan CS RentalPlus..."
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2.5 font-mono text-xs leading-relaxed focus:border-[#007aff] focus:outline-none dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <Switch
            isSelected={isActive}
            onChange={setIsActive}
            className="group inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>Aktifkan sebagai konteks sistem Gemini AI</span>
          </Switch>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setEditorOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Dokumen"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={importOpen}
        onOpenChange={setImportOpen}
        title="Import File Knowledge (.md)"
        subtitle="Pilih file Markdown dari komputer untuk membuat dokumen baru atau menimpa versi lama."
      >
        <form onSubmit={handleImportSubmit} className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#f5f5f7] px-4 py-6 text-center transition-colors hover:border-[#007aff] dark:border-zinc-700 dark:bg-black">
            <Upload className="h-5 w-5 text-zinc-500" />
            <span className="text-xs font-medium">
              {importFilename
                ? `File terpilih: ${importFilename}`
                : "Pilih file Markdown (.md)"}
            </span>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Heading pertama (# Judul) otomatis dipakai sebagai judul dokumen.
            </span>
            <input
              type="file"
              accept=".md,text/markdown"
              onChange={(event) => {
                void handleFileSelect(event);
              }}
              className="hidden"
            />
          </label>

          <div className="space-y-1">
            <label className="text-xs text-zinc-500 dark:text-zinc-400">
              Mode Penyimpanan
            </label>
            <select
              value={replaceDocId}
              onChange={(event) => setReplaceDocId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            >
              <option value="">Buat sebagai dokumen baru</option>
              {docs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  Timpa dokumen: {doc.title} ({doc.slug}.md)
                </option>
              ))}
            </select>
          </div>

          {importContent && (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500 dark:text-zinc-400">
                Pratinjau Isi ({importContent.length.toLocaleString("id-ID")} karakter)
              </label>
              <textarea
                rows={6}
                required
                value={importContent}
                onChange={(event) => setImportContent(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-black"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setImportOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={importing || !importFilename || !importContent.trim()}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {importing ? "Mengimpor..." : "Import Sekarang"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
