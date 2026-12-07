"use client";

import { Camera, Check, CheckCircle2 } from "lucide-react";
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
  statusCode: string;
  onNotify: (type: "ok" | "error", text: string) => void;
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
  statusCode,
  onNotify,
}: OrderInspectionSectionProps) {
  const [items, setItems] = useState<InspectionItem[]>([]);
  const [phase, setPhase] = useState<"handover" | "return">(
    statusCode === "rent" ? "return" : "handover"
  );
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
        onNotify("error", data.error ?? "Gagal menyimpan inspeksi kondisi unit.");
        return;
      }
      setItems(data.items);
      setBatteryHealth("");
      setPhysicalNotes("");
      setFiles([]);
      onNotify(
        "ok",
        sendToWhatsapp
          ? "Checklist & foto kondisi unit tersimpan dan dikirim ke WA penyewa."
          : "Checklist & foto kondisi unit tersimpan."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">
          Checklist & Foto Kondisi Unit ({items.length})
        </p>
        <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 text-[11px] dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setPhase("handover")}
            className={
              phase === "handover"
                ? "cursor-pointer rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "cursor-pointer rounded-md px-2.5 py-1 text-zinc-500"
            }
          >
            Serah Terima
          </button>
          <button
            type="button"
            onClick={() => setPhase("return")}
            className={
              phase === "return"
                ? "cursor-pointer rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950"
                : "cursor-pointer rounded-md px-2.5 py-1 text-zinc-500"
            }
          >
            Pengembalian
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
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
            placeholder="Kondisi fisik (mis. mulus, tidak ada lecet)"
            className="rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-xs dark:border-zinc-700 dark:bg-black sm:col-span-2"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900">
            <Camera className="h-3.5 w-3.5" />
            <span>
              {files.length > 0
                ? `${files.length} foto dipilih`
                : "Ambil / Pilih Foto (Maks 4)"}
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
            <span>Kirim bukti ke WA penyewa</span>
          </label>
        </div>

        <Button
          type="submit"
          isDisabled={saving}
          className="w-full cursor-pointer rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
        >
          {saving
            ? "Menyimpan..."
            : phase === "handover"
              ? "Simpan Bukti Serah Terima"
              : "Simpan Bukti Pengembalian"}
        </Button>
      </form>

      {items.length > 0 && (
        <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          {items.map((item) => (
            <div
              key={item.id}
              className="space-y-1.5 rounded-xl bg-[#f5f5f7] p-2.5 text-xs dark:bg-black"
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
      )}
    </div>
  );
}
