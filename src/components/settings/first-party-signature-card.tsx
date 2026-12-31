"use client";

import { FileSignature, Trash2, Upload } from "lucide-react";
import Image from "next/image";
import { ChangeEvent, useRef, useState } from "react";
import { Button } from "react-aria-components";
import { SignaturePad } from "@/components/orders/signature-pad";

interface FirstPartySignatureCardProps {
  initialHasSignature: boolean;
  canWrite: boolean;
}

export function FirstPartySignatureCard({
  initialHasSignature,
  canWrite,
}: FirstPartySignatureCardProps) {
  const [hasSignature, setHasSignature] = useState(initialHasSignature);
  const [previewVersion, setPreviewVersion] = useState(1);
  const [editing, setEditing] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function saveDataUrl(dataUrl: string) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/settings/agreement-signature", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signatureDataUrl: dataUrl }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menyimpan tanda tangan.",
        });
        return;
      }
      setHasSignature(true);
      setPreviewVersion((v) => v + 1);
      setEditing(false);
      setSignatureDataUrl(null);
      setFeedback({
        type: "ok",
        text: "Tanda tangan Pihak Pertama tersimpan dan akan muncul otomatis di PDF surat perjanjian.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (file.type !== "image/png") {
      setFeedback({
        type: "error",
        text: "File tanda tangan harus berformat PNG (disarankan latar transparan/putih).",
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void saveDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleDelete() {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/settings/agreement-signature", {
        method: "DELETE",
      });
      if (!response.ok) {
        setFeedback({ type: "error", text: "Gagal menghapus tanda tangan." });
        return;
      }
      setHasSignature(false);
      setEditing(false);
      setFeedback({ type: "ok", text: "Tanda tangan Pihak Pertama dihapus." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3 border-t border-zinc-200/90 pt-6 dark:border-zinc-800/90">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <FileSignature className="h-4 w-4 text-[#007aff] dark:text-[#0a84ff]" />
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Tanda Tangan Pihak Pertama (Surat Perjanjian)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Dicetak otomatis di kolom Pihak Pertama pada setiap PDF surat
            perjanjian resmi.
          </p>
        </div>

        {canWrite && !editing && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              onPress={() => setEditing(true)}
              className="cursor-pointer rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
            >
              {hasSignature ? "Ganti TTD" : "Buat / Upload TTD"}
            </Button>
            {hasSignature && (
              <Button
                type="button"
                isDisabled={saving}
                onPress={() => {
                  void handleDelete();
                }}
                aria-label="Hapus tanda tangan"
                className="cursor-pointer rounded-xl bg-red-600 p-2 text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      {hasSignature && !editing ? (
        <div className="flex flex-col items-start gap-2">
          <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700">
            <Image
              src={`/api/settings/agreement-signature?v=${previewVersion}`}
              alt="Tanda tangan Pihak Pertama"
              width={220}
              height={80}
              unoptimized
              className="h-20 w-auto object-contain"
            />
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Tanda tangan aktif dan siap dipakai pada surat perjanjian PDF.
          </p>
        </div>
      ) : canWrite ? (
        <div className="space-y-3">
          <SignaturePad disabled={saving} onChange={setSignatureDataUrl} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                type="button"
                isDisabled={saving}
                onPress={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload PNG</span>
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {hasSignature && (
                <Button
                  type="button"
                  onPress={() => {
                    setEditing(false);
                    setSignatureDataUrl(null);
                  }}
                  className="cursor-pointer rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  Batal
                </Button>
              )}
              <Button
                type="button"
                isDisabled={saving || !signatureDataUrl}
                onPress={() => {
                  if (signatureDataUrl) {
                    void saveDataUrl(signatureDataUrl);
                  }
                }}
                className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
              >
                {saving ? "Menyimpan..." : "Simpan Tanda Tangan"}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-zinc-500">
          Tanda tangan Pihak Pertama belum diatur.
        </p>
      )}
    </section>
  );
}
