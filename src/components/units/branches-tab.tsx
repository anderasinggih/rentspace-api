"use client";

import { MapPin, Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button, Switch } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import type { BranchDto } from "./types";

interface BranchesTabProps {
  branches: BranchDto[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "error", text: string) => void;
}

function parseHoursText(rawJson: string | undefined): string {
  if (!rawJson) {
    return "";
  }
  try {
    const parsed = JSON.parse(rawJson) as Record<string, string>;
    return (
      parsed.jadwal ?? parsed.senin_minggu ?? Object.values(parsed)[0] ?? ""
    );
  } catch {
    return rawJson;
  }
}

export function BranchesTab({
  branches,
  onRefresh,
  onNotify,
}: BranchesTabProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [operatingHours, setOperatingHours] = useState("");
  const [pickupNotes, setPickupNotes] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  function openCreate() {
    setEditingId(null);
    setCode("");
    setName("");
    setPhone("");
    setAddress("");
    setCity("");
    setMapsUrl("");
    setLatitude("");
    setLongitude("");
    setOperatingHours("");
    setPickupNotes("");
    setIsActive(true);
    setSheetOpen(true);
  }

  function openEdit(branch: BranchDto) {
    setEditingId(branch.id);
    setCode(branch.code);
    setName(branch.name);
    setPhone(branch.phone);
    setAddress(branch.location?.address ?? "");
    setCity(branch.location?.city ?? "");
    setMapsUrl(branch.location?.mapsUrl ?? "");
    setLatitude(branch.location?.latitude ?? "");
    setLongitude(branch.location?.longitude ?? "");
    setOperatingHours(parseHoursText(branch.location?.operatingHoursJson));
    setPickupNotes(branch.location?.pickupNotes ?? "");
    setIsActive(branch.isActive);
    setSheetOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch("/api/units/branches", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId ?? undefined,
          code,
          name,
          phone,
          address,
          city,
          mapsUrl,
          latitude,
          longitude,
          operatingHours,
          pickupNotes,
          isActive,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        onNotify("error", data.error ?? "Gagal menyimpan data cabang.");
        return;
      }
      setSheetOpen(false);
      await onRefresh();
      onNotify(
        "ok",
        editingId ? "Cabang & lokasi diperbarui." : "Cabang baru ditambahkan."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(branch: BranchDto) {
    const response = await fetch("/api/units/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: branch.id,
        toggleOnly: true,
        isActive: !branch.isActive,
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal mengubah status cabang.");
      return;
    }
    await onRefresh();
    onNotify(
      "ok",
      branch.isActive ? "Cabang dinonaktifkan." : "Cabang diaktifkan."
    );
  }

  async function handleDelete(id: number) {
    const response = await fetch(`/api/units/branches?id=${id}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menghapus cabang.");
      return;
    }
    await onRefresh();
    onNotify("ok", "Cabang dihapus.");
  }

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#1c1c1e] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <h2 className="text-sm font-semibold">
          Daftar Cabang & Lokasi ({branches.length})
        </h2>
        <Button
          type="button"
          onPress={openCreate}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-4 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Cabang</span>
        </Button>
      </div>

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {branches.map((branch) => (
          <div key={branch.id} className="py-4 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold">
                    {branch.code}
                  </span>
                  <span className="text-sm font-semibold">{branch.name}</span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  WA/Telp: {branch.phone} ·{" "}
                  {branch.isActive ? "Aktif" : "Nonaktif"}
                  {branch.usage
                    ? ` · ${branch.usage.unitCount} unit · ${branch.usage.orderCount} transaksi · ${branch.usage.financeCount} keuangan`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onPress={() => handleToggleActive(branch)}
                  className="cursor-pointer rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  {branch.isActive ? "Nonaktifkan" : "Aktifkan"}
                </Button>
                <Button
                  type="button"
                  onPress={() => openEdit(branch)}
                  className="cursor-pointer rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-950"
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  onPress={() => handleDelete(branch.id)}
                  className="cursor-pointer rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                >
                  Hapus
                </Button>
              </div>
            </div>

            {branch.location && (
              <div className="rounded-xl border border-zinc-200 p-3 text-xs space-y-1 dark:border-zinc-800">
                <p className="font-medium">
                  {branch.location.city} — {branch.location.address}
                </p>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Jam: {parseHoursText(branch.location.operatingHoursJson)} ·{" "}
                  {branch.location.pickupNotes}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={branch.location.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#007aff] hover:underline dark:text-[#0a84ff]"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Buka Google Maps
                  </a>
                  {branch.location.latitude && branch.location.longitude && (
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {branch.location.latitude}, {branch.location.longitude}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <FormSheet
        isOpen={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingId ? "Edit Cabang & Lokasi" : "Tambah Cabang & Lokasi"}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="Kode (PWT-BARAT)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              required
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Telepon (08...)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nama Cabang"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              required
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="Kota"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <textarea
            rows={2}
            required
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Alamat lengkap lokasi cabang"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <input
            type="url"
            required
            value={mapsUrl}
            onChange={(event) => setMapsUrl(event.target.value)}
            placeholder="Link Google Maps (https://maps.google.com/...)"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
              placeholder="Latitude (opsional)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
              placeholder="Longitude (opsional)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
            />
          </div>

          <input
            type="text"
            required
            value={operatingHours}
            onChange={(event) => setOperatingHours(event.target.value)}
            placeholder="Jam Operasional (08:00 - 21:00)"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <textarea
            rows={2}
            required
            value={pickupNotes}
            onChange={(event) => setPickupNotes(event.target.value)}
            placeholder="Catatan pengambilan unit di lokasi"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />

          <Switch
            isSelected={isActive}
            onChange={setIsActive}
            className="group inline-flex cursor-pointer items-center gap-3 text-xs font-medium"
          >
            <div className="flex h-6 w-11 items-center rounded-full bg-zinc-300 p-0.5 transition-colors group-data-[selected]:bg-[#007aff] dark:bg-zinc-700 dark:group-data-[selected]:bg-[#0a84ff]">
              <span className="h-5 w-5 rounded-full bg-white shadow transition-transform group-data-[selected]:translate-x-5" />
            </div>
            <span>{isActive ? "Cabang Aktif" : "Cabang Nonaktif"}</span>
          </Switch>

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
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {saving ? "Menyimpan..." : "Simpan Cabang"}
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
