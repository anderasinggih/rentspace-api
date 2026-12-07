"use client";

import { Camera, Check, CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import Image from "next/image";
import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import { Button } from "react-aria-components";
import { formatDateTimeId } from "@/lib/format";

interface InspectionItem {
  id: number;
  orderId: number;
  phase: "handover" | "return";
  batteryHealth: number | null;
  accessories: string[];
  physicalNotes: string | null;
  photoUrls: string[];
  sentToWhatsapp: boolean;
  actorName: string;
  createdAt: string;
}

interface OrderInspectionSectionProps {
  orderId: number;
  phase: "handover" | "return";
  readOnly?: boolean;
  onNotify?: (type: "ok" | "error", text: string) => void;
}

const ACCESSORY_OPTIONS = [
  "Unit HP",
  "Charger",
  "Kabel",
  "Case",
  "Dus / Box",
] as const;

export function OrderInspectionSection({
  orderId,
  phase,
  readOnly = false,
  onNotify,
}: OrderInspectionSectionProps) {
  const [items, setItems] = useState<InspectionItem[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [batteryHealth, setBatteryHealth] = useState("");
  const [accessories, setAccessories] = useState<string[]>([
    "Unit HP",
    "Charger",
    "Kabel",
  ]);
  const [physicalNotes, setPhysicalNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sendToWhatsapp, setSendToWhatsapp] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch(`/api/orders/${orderId}/inspections`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: InspectionItem[] } | null) => {
        if (active && data?.items) {
          setItems(data.items);
        }
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  function toggleAccessory(label: string) {
    setAccessories((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : [...prev, label]
    );
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []).slice(0, 4);
    setFiles(picked);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("phase", phase);
      if (batteryHealth.trim()) {
        formData.append("batteryHealth", batteryHealth.trim());
      }
      formData.append("accessories", JSON.stringify(accessories));
      if (physicalNotes.trim()) {
        formData.append("physicalNotes", physicalNotes.trim());
      }
      if (sendToWhatsapp) {
        formData.append("sendToWhatsapp", "1");
      }
      for (const file of files) {
        formData.append("photos", file);
      }

      const response = await fetch(`/api/orders/${orderId}/inspections`, {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as {
        error?: string;
        items?: InspectionItem[];
      };
      if (!response.ok || !data.items) {
        onNotify?.(
          "error",
          data.error ?? "Gagal menyimpan inspeksi kondisi unit."
        );
        return;
      }
      setItems(data.items);
      setBatteryHealth("");
      setPhysicalNotes("");
      setFiles([]);
      setExpanded(false);
      onNotify?.(
        "ok",
        sendToWhatsapp
          ? "Foto & checklist kondisi tersimpan dan dikirim ke WA penyewa."
          : "Foto & checklist kondisi tersimpan."
      );
    } finally {
      setSaving(false);
    }
  }

  const visibleItems = readOnly
    ? items
    : items.filter((item) => item.phase === phase);

  if (readOnly) {
    if (visibleItems.length === 0) {
      return null;
    }
    return (
      <div className="space-y-2">
        <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Foto & Checklist Kondisi ({visibleItems.length})
        </p>
        {visibleItems.map((item) => (
          <div
            key={item.id}
            className="space-y-1.5 rounded-xl bg-[#f5f5f7] p-3 text-xs dark:bg-black"
          >
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-semibold">
                {item.phase === "handover" ? "Serah Terima" : "Pengembalian"}
                {item.batteryHealth !== null
                  ? ` · BH ${item.batteryHealth}%`
                  : ""}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                {item.sentToWhatsapp && (
                  <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                )}
                {formatDateTimeId(item.createdAt)}
              </span>
            </div>
            {item.accessories.length > 0 && (
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                Kelengkapan: {item.accessories.join(", ")}
              </p>
            )}
            {item.physicalNotes && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {item.physicalNotes}
              </p>
            )}
            {item.photoUrls.length > 0 && (
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {item.photoUrls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800"
                  >
                    <Image
                      src={url}
                      alt="Foto inspeksi unit"
                      width={96}
                      height={96}
                      unoptimized
                      className="h-16 w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-900"
      >
        <span className="inline-flex items-center gap-2">
          <Camera className="h-3.5 w-3.5 text-zinc-500" />
          <span>
            Foto & Checklist Kondisi (Opsional)
            {visibleItems.length > 0 ? ` · ${visibleItems.length} tersimpan` : ""}
          </span>
        </span>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-zinc-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-zinc-400" />
        )}
      </button>

      {expanded && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 border-t border-zinc-200 p-3.5 dark:border-zinc-800"
        >
          <div className="flex flex-wrap gap-1.5">
            {ACCESSORY_OPTIONS.map((item) => {
              const active = accessories.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleAccessory(item)}
                  className={
                    active
                      ? "inline-flex cursor-pointer items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-300 px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                  }
                >
                  {active && <Check className="h-3 w-3" />}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="number"
              min={1}
              max={100}
              value={batteryHealth}
              onChange={(event) => setBatteryHealth(event.target.value)}
              placeholder="Battery Health (%)"
              className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs tabular-nums dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              value={physicalNotes}
              onChange={(event) => setPhysicalNotes(event.target.value)}
              placeholder="Kondisi fisik (mis. mulus)"
              className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black sm:col-span-2"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
              <Camera className="h-3.5 w-3.5" />
              <span>
                {files.length > 0
                  ? `${files.length} foto dipilih`
                  : "Ambil / Pilih Foto"}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={sendToWhatsapp}
                onChange={(event) => setSendToWhatsapp(event.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 accent-[#007aff]"
              />
              <span>Kirim ke WA penyewa</span>
            </label>
          </div>

          <Button
            type="submit"
            isDisabled={saving}
            className="w-full cursor-pointer rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-100 data-[disabled]:opacity-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {saving ? "Menyimpan..." : "Simpan Foto & Checklist"}
          </Button>
        </form>
      )}
    </div>
  );
}
