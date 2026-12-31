"use client";

import { Plus } from "lucide-react";
import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
import { FormSheet } from "@/components/ui/form-sheet";
import { formatRupiah } from "@/lib/format";
import type {
  BranchDto,
  UnitCategoryDto,
  UnitModelDto,
  UnitPricingTierDto,
} from "./types";

interface ModelsTiersTabProps {
  categories: UnitCategoryDto[];
  models: UnitModelDto[];
  branches: BranchDto[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "error", text: string) => void;
}

export function ModelsTiersTab({
  categories,
  models,
  branches,
  onRefresh,
  onNotify,
}: ModelsTiersTabProps) {
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [catName, setCatName] = useState("");

  const [modelSheetOpen, setModelSheetOpen] = useState(false);
  const [editingModelId, setEditingModelId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<string>(
    categories[0] ? String(categories[0].id) : ""
  );
  const [brand, setBrand] = useState("");
  const [modelName, setModelName] = useState("");
  const [storageSpec, setStorageSpec] = useState("");
  const [colorDefault, setColorDefault] = useState("");

  const [tierSheetOpen, setTierSheetOpen] = useState(false);
  const [tierModelId, setTierModelId] = useState<string>(
    models[0] ? String(models[0].id) : ""
  );
  const [tierBranchId, setTierBranchId] = useState<string>("");
  const [tierLabel, setTierLabel] = useState("");
  const [tierHours, setTierHours] = useState("");
  const [tierPrice, setTierPrice] = useState("");
  const [editingTierId, setEditingTierId] = useState<number | null>(null);

  async function handleAddCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/units/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: catName, sortOrder: categories.length + 1 }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menambah kategori.");
      return;
    }
    setCatName("");
    setCatSheetOpen(false);
    await onRefresh();
    onNotify("ok", "Kategori ditambahkan.");
  }

  function openCreateModel() {
    setEditingModelId(null);
    setCategoryId(categories[0] ? String(categories[0].id) : "");
    setBrand("");
    setModelName("");
    setStorageSpec("");
    setColorDefault("");
    setModelSheetOpen(true);
  }

  function openEditModel(model: UnitModelDto) {
    setEditingModelId(model.id);
    setCategoryId(String(model.categoryId));
    setBrand(model.brand);
    setModelName(model.name);
    setStorageSpec(model.storageSpec);
    setColorDefault(model.colorDefault);
    setModelSheetOpen(true);
  }

  async function handleSaveModel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/units/models", {
      method: editingModelId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingModelId ?? undefined,
        categoryId: Number(categoryId),
        brand,
        name: modelName,
        storageSpec,
        colorDefault,
        isActive: true,
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menyimpan model.");
      return;
    }
    setModelSheetOpen(false);
    await onRefresh();
    onNotify("ok", editingModelId ? "Model diperbarui." : "Model ditambahkan.");
  }

  async function handleDeleteModel(id: number) {
    const response = await fetch(`/api/units/models?id=${id}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menghapus model.");
      return;
    }
    await onRefresh();
    onNotify("ok", "Model dihapus.");
  }

  function openCreateTier(defaultModelId?: number) {
    setEditingTierId(null);
    setTierModelId(
      defaultModelId
        ? String(defaultModelId)
        : models[0]
          ? String(models[0].id)
          : ""
    );
    setTierBranchId("");
    setTierLabel("");
    setTierHours("");
    setTierPrice("");
    setTierSheetOpen(true);
  }

  function openEditTier(tier: UnitPricingTierDto) {
    setEditingTierId(tier.id);
    setTierModelId(String(tier.unitModelId));
    setTierBranchId(tier.branchId ? String(tier.branchId) : "");
    setTierLabel(tier.label);
    setTierHours(String(tier.durationHours));
    setTierPrice(String(tier.price));
    setTierSheetOpen(true);
  }

  async function handleSaveTier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/units/tiers", {
      method: editingTierId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingTierId ?? undefined,
        unitModelId: Number(tierModelId),
        branchId: tierBranchId ? Number(tierBranchId) : null,
        label: tierLabel,
        durationHours: Number(tierHours),
        price: Number(tierPrice),
        isActive: true,
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menyimpan paket harga.");
      return;
    }
    setTierSheetOpen(false);
    await onRefresh();
    onNotify("ok", "Paket harga disimpan.");
  }

  async function handleDeleteTier(id: number) {
    const response = await fetch(`/api/units/tiers?id=${id}`, {
      method: "DELETE",
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      onNotify("error", data.error ?? "Gagal menghapus paket harga.");
      return;
    }
    await onRefresh();
    onNotify("ok", "Paket harga dihapus.");
  }

  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">
            Katalog Model & Tarif ({models.length})
          </h2>
          <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            {categories.map((cat) => (
              <span
                key={cat.id}
                className="rounded-lg border border-zinc-200 px-2 py-0.5 dark:border-zinc-700"
              >
                {cat.name}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onPress={() => setCatSheetOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Kategori</span>
          </Button>
          <Button
            type="button"
            isDisabled={models.length === 0}
            onPress={() => openCreateTier()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Paket Harga</span>
          </Button>
          <Button
            type="button"
            isDisabled={categories.length === 0}
            onPress={openCreateModel}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Model</span>
          </Button>
        </div>
      </div>

      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {models.map((model) => (
          <div key={model.id} className="py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">
                  {model.brand} {model.name} · {model.storageSpec}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Kategori: {model.category.name} · Warna default:{" "}
                  {model.colorDefault}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onPress={() => openCreateTier(model.id)}
                  className="cursor-pointer rounded-xl bg-[#007aff] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
                >
                  + Harga
                </Button>
                <Button
                  type="button"
                  onPress={() => openEditModel(model)}
                  className="cursor-pointer rounded-xl bg-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  onPress={() => handleDeleteModel(model.id)}
                  className="cursor-pointer rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                >
                  Hapus
                </Button>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {model.pricingTiers.map((tier) => (
                <div
                  key={tier.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                >
                  <div>
                    <p className="font-medium">
                      {tier.label} ({tier.durationHours} jam)
                    </p>
                    <p className="tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatRupiah(tier.price)}
                      {tier.branchId
                        ? ` · ${branchNameById.get(tier.branchId) ?? "Cabang"}`
                        : " · Semua Cabang"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      onPress={() => openEditTier(tier)}
                      className="cursor-pointer rounded-lg bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      onPress={() => handleDeleteTier(tier.id)}
                      className="cursor-pointer rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600"
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
              {model.pricingTiers.length === 0 && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Belum ada paket harga untuk model ini.
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <FormSheet
        isOpen={catSheetOpen}
        onOpenChange={setCatSheetOpen}
        title="Tambah Kategori Unit"
      >
        <form onSubmit={handleAddCategory} className="space-y-4">
          <input
            type="text"
            required
            value={catName}
            onChange={(event) => setCatName(event.target.value)}
            placeholder="Mis. Android Flagship"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              onPress={() => setCatSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              Simpan Kategori
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={modelSheetOpen}
        onOpenChange={setModelSheetOpen}
        title={editingModelId ? "Edit Model Perangkat" : "Tambah Model Perangkat"}
      >
        <form onSubmit={handleSaveModel} className="space-y-3.5">
          <select
            required
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
              placeholder="Merek (Apple)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              required
              value={storageSpec}
              onChange={(event) => setStorageSpec(event.target.value)}
              placeholder="Storage (256 GB)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <input
            type="text"
            required
            value={modelName}
            onChange={(event) => setModelName(event.target.value)}
            placeholder="Nama Model (iPhone 15 Pro Max)"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />
          <input
            type="text"
            required
            value={colorDefault}
            onChange={(event) => setColorDefault(event.target.value)}
            placeholder="Warna Bawaan"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setModelSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              {editingModelId ? "Perbarui Model" : "Simpan Model"}
            </Button>
          </div>
        </form>
      </FormSheet>

      <FormSheet
        isOpen={tierSheetOpen}
        onOpenChange={setTierSheetOpen}
        title={editingTierId ? "Edit Paket Harga" : "Tambah Paket Harga"}
      >
        <form onSubmit={handleSaveTier} className="space-y-3.5">
          <select
            required
            value={tierModelId}
            onChange={(event) => setTierModelId(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.storageSpec})
              </option>
            ))}
          </select>
          <select
            value={tierBranchId}
            onChange={(event) => setTierBranchId(event.target.value)}
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          >
            <option value="">Berlaku Semua Cabang</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                Khusus {b.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={tierLabel}
            onChange={(event) => setTierLabel(event.target.value)}
            placeholder="Label (mis. 24 Jam, 3 Hari)"
            className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm dark:border-zinc-700 dark:bg-black"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              required
              value={tierHours}
              onChange={(event) => setTierHours(event.target.value)}
              placeholder="Durasi (jam)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="number"
              min={1}
              required
              value={tierPrice}
              onChange={(event) => setTierPrice(event.target.value)}
              placeholder="Harga (Rp)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3.5 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              onPress={() => setTierSheetOpen(false)}
              className="cursor-pointer rounded-xl bg-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-300 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Batal
            </Button>
            <Button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0a84ff]"
            >
              Simpan Paket Harga
            </Button>
          </div>
        </form>
      </FormSheet>
    </div>
  );
}
