"use client";

import {
  Check,
  Copy,
  MessageCircle,
  Pencil,
  RefreshCw,
  Send,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { CRM_STATUS_TONE_BADGE, type CrmStatusTone } from "@/lib/crm-level";
import { formatDateTimeId } from "@/lib/format";
import {
  COMMUNICATION_STYLE_OPTIONS,
  type CommunicationStyle,
  type RentalPurposeItem,
} from "@/lib/rental-purpose";
import type { CustomerPersonalizationView } from "@/services/personalization.service";

interface CustomerPersonalizationCardProps {
  customerId: number;
  chatHref: string | null;
  personalization: CustomerPersonalizationView | null;
  availablePurposes: RentalPurposeItem[];
  canEdit: boolean;
  onUpdated: () => Promise<void>;
}

const DRAFT_GOAL_PRESETS = [
  "Follow-up repeat order sesuai kebutuhan utamanya",
  "Sapa pelanggan lama dan tanyakan rencana acara terdekat",
  "Infokan promo aktif yang relevan dengan profil penyewa",
  "Rekomendasikan unit favorit untuk jadwal akhir pekan",
];

function getStyleLabel(style: CommunicationStyle | null): string {
  if (!style) {
    return "Belum ditentukan";
  }
  return (
    COMMUNICATION_STYLE_OPTIONS.find((item) => item.value === style)?.label ??
    style
  );
}

export function CustomerPersonalizationCard({
  customerId,
  chatHref,
  personalization,
  availablePurposes,
  canEdit,
  onUpdated,
}: CustomerPersonalizationCardProps) {
  const [editing, setEditing] = useState(false);
  const [purposeCode, setPurposeCode] = useState(
    personalization?.primaryPurposeCode ?? ""
  );
  const [commStyle, setCommStyle] = useState<string>(
    personalization?.preferredCommunicationStyle ?? ""
  );
  const [modelHint, setModelHint] = useState(
    personalization?.preferredModelHint ?? ""
  );
  const [summary, setSummary] = useState(
    personalization?.personalizationSummary ?? ""
  );
  const [marketingAngle, setMarketingAngle] = useState(
    personalization?.marketingAngle ?? ""
  );

  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [draftGoal, setDraftGoal] = useState(DRAFT_GOAL_PRESETS[0]);
  const [draftText, setDraftText] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  function handleToggleEdit() {
    if (!editing) {
      setPurposeCode(personalization?.primaryPurposeCode ?? "");
      setCommStyle(personalization?.preferredCommunicationStyle ?? "");
      setModelHint(personalization?.preferredModelHint ?? "");
      setSummary(personalization?.personalizationSummary ?? "");
      setMarketingAngle(personalization?.marketingAngle ?? "");
    }
    setEditing((prev) => !prev);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/customers/${customerId}/personalization`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            primaryPurposeCode: purposeCode || null,
            preferredCommunicationStyle: commStyle || null,
            preferredModelHint: modelHint.trim() || null,
            personalizationSummary: summary.trim() || null,
            marketingAngle: marketingAngle.trim() || null,
          }),
        }
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menyimpan personalisasi penyewa.",
        });
        return;
      }
      setEditing(false);
      await onUpdated();
      setFeedback({ type: "ok", text: "Profil personalisasi disimpan." });
    } finally {
      setSaving(false);
    }
  }

  async function handleAnalyzeAi() {
    setAnalyzing(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/customers/${customerId}/personalization`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "analyze" }),
        }
      );
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal menganalisis profil dengan AI.",
        });
        return;
      }
      setEditing(false);
      await onUpdated();
      setFeedback({
        type: "ok",
        text: "Profil personalisasi diperbarui berdasarkan riwayat chat & order.",
      });
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDrafting(true);
    setFeedback(null);
    setCopied(false);
    try {
      const response = await fetch(
        `/api/customers/${customerId}/personalization`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "draft_message",
            goal: draftGoal,
          }),
        }
      );
      const payload = (await response.json()) as {
        draftText?: string;
        error?: string;
      };
      if (!response.ok || !payload.draftText) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Gagal membuat draft pesan personal.",
        });
        return;
      }
      setDraftText(payload.draftText);
    } finally {
      setDrafting(false);
    }
  }

  async function handleCopyDraft() {
    if (!draftText.trim()) {
      return;
    }
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({
        type: "error",
        text: "Tidak dapat menyalin otomatis. Salin teks langsung dari kotak pesan.",
      });
    }
  }

  const purposeToneKey =
    personalization?.primaryPurposeTone &&
    personalization.primaryPurposeTone in CRM_STATUS_TONE_BADGE
      ? (personalization.primaryPurposeTone as CrmStatusTone)
      : "zinc";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold">Personalisasi & Marketing</p>
          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Catatan karakter individu untuk komunikasi AI & penawaran yang pas.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              isDisabled={analyzing || saving}
              onPress={() => {
                void handleAnalyzeAi();
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
            >
              <RefreshCw
                className={analyzing ? "h-3 w-3 animate-spin" : "h-3 w-3"}
              />
              <span>{analyzing ? "Menganalisis..." : "Analisis AI"}</span>
            </Button>
            <button
              type="button"
              onClick={handleToggleEdit}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <Pencil className="h-3 w-3" />
              <span>{editing ? "Batal" : "Edit"}</span>
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <p
          className={
            feedback.type === "error"
              ? "mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              : "mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
          }
        >
          {feedback.text}
        </p>
      )}

      {editing ? (
        <form onSubmit={handleSave} className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Tujuan Sewa Utama
              </label>
              <select
                value={purposeCode}
                onChange={(event) => setPurposeCode(event.target.value)}
                className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="">Belum ditentukan</option>
                {availablePurposes.map((purpose) => (
                  <option key={purpose.code} value={purpose.code}>
                    {purpose.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Gaya Komunikasi
              </label>
              <select
                value={commStyle}
                onChange={(event) => setCommStyle(event.target.value)}
                className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              >
                <option value="">Belum ditentukan</option>
                {COMMUNICATION_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Preferensi Unit / Seri
            </label>
            <input
              type="text"
              maxLength={120}
              value={modelHint}
              onChange={(event) => setModelHint(event.target.value)}
              placeholder="mis. iPhone 15 Pro Max / Samsung S24 Ultra"
              className="h-9 w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Ringkasan Karakter & Kebutuhan
            </label>
            <textarea
              rows={2}
              maxLength={600}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Ringkasan kebiasaan sewa, waktu pengambilan favorit, atau kebutuhan spesifik..."
              className="w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Pendekatan Marketing
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={marketingAngle}
              onChange={(event) => setMarketingAngle(event.target.value)}
              placeholder="mis. Tawarkan booking awal H-3 sebelum konser dan soroti kamera zoom + baterai awet"
              className="w-full rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              onPress={() => setEditing(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              isDisabled={saving}
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-[10px] text-zinc-500">Tujuan Sewa Utama</dt>
            <dd className="mt-1">
              {personalization?.primaryPurposeLabel ? (
                <span
                  className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${CRM_STATUS_TONE_BADGE[purposeToneKey]}`}
                >
                  {personalization.primaryPurposeLabel}
                </span>
              ) : (
                <span className="text-zinc-400">Belum ditentukan</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] text-zinc-500">Gaya Komunikasi</dt>
            <dd className="mt-1 font-medium">
              {getStyleLabel(
                personalization?.preferredCommunicationStyle ?? null
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] text-zinc-500">Preferensi Unit</dt>
            <dd className="mt-1 font-medium">
              {personalization?.preferredModelHint ?? "-"}
            </dd>
          </div>
          <div className="sm:col-span-3">
            <dt className="text-[10px] text-zinc-500">Ringkasan Profil</dt>
            <dd className="mt-0.5 leading-relaxed text-zinc-700 dark:text-zinc-300">
              {personalization?.personalizationSummary ??
                "Belum ada ringkasan. Klik Analisis AI atau Edit untuk melengkapi."}
            </dd>
          </div>
          <div className="sm:col-span-3">
            <dt className="text-[10px] text-zinc-500">Pendekatan Marketing</dt>
            <dd className="mt-0.5 leading-relaxed text-zinc-700 dark:text-zinc-300">
              {personalization?.marketingAngle ?? "-"}
            </dd>
          </div>
          {personalization?.lastPersonalizedAt && (
            <div className="sm:col-span-3">
              <p className="text-[10px] text-zinc-400">
                Terakhir diperbarui:{" "}
                {formatDateTimeId(personalization.lastPersonalizedAt)}
              </p>
            </div>
          )}
        </dl>
      )}

      {canEdit && (
        <div className="mt-4 border-t border-zinc-200 pt-3.5 dark:border-zinc-800">
          <p className="text-xs font-semibold">Draft Pesan Personal (AI)</p>
          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            Susun pesan WhatsApp yang disesuaikan dengan profil penyewa ini
            untuk ditinjau sebelum dikirim.
          </p>

          <form onSubmit={handleGenerateDraft} className="mt-2.5 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {DRAFT_GOAL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftGoal(preset)}
                  className={
                    draftGoal === preset
                      ? "cursor-pointer rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  }
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                value={draftGoal}
                onChange={(event) => setDraftGoal(event.target.value)}
                placeholder="Tujuan pesan personal..."
                className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-300 bg-[#f5f5f7] px-2.5 text-xs dark:border-zinc-700 dark:bg-black"
              />
              <Button
                type="submit"
                isDisabled={drafting}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#007aff] px-3.5 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{drafting ? "Menyusun..." : "Buat Draft"}</span>
              </Button>
            </div>
          </form>

          {draftText && (
            <div className="mt-3 space-y-2 rounded-xl border border-zinc-200 bg-[#f5f5f7] p-3 dark:border-zinc-800 dark:bg-black">
              <textarea
                rows={4}
                value={draftText}
                onChange={(event) => setDraftText(event.target.value)}
                className="w-full resize-none bg-transparent text-xs leading-relaxed focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  onPress={() => {
                    void handleCopyDraft();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copied ? "Tersalin" : "Salin Pesan"}</span>
                </Button>
                {chatHref && (
                  <Link
                    href={chatHref}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#007aff] px-2.5 py-1 text-[11px] font-medium text-white dark:bg-[#0a84ff]"
                  >
                    <MessageCircle className="h-3 w-3" />
                    <span>Buka Live Chat</span>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
