"use client";

import { FormEvent, useState } from "react";
import { Button } from "react-aria-components";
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
  const [catName, setCatName] = useState("");
  const [editingModelId, setEditingModelId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<string>(
    categories[0] ? String(categories[0].id) : ""
  );
  const [brand, setBrand] = useState("");
  const [modelName, setModelName] = useState("");
  const [storageSpec, setStorageSpec] = useState("");
  const [colorDefault, setColorDefault] = useState("");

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
    await onRefresh();
    onNotify("ok", "Kategori ditambahkan.");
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
    setEditingModelId(null);
    setBrand("");
    setModelName("");
    setStorageSpec("");
    setColorDefault("");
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
    setEditingTierId(null);
    setTierBranchId("");
    setTierLabel("");
    setTierHours("");
    setTierPrice("");
    await onRefresh();
    onNotify("ok", "Paket harga disimpan.");
  }

  function startEditTier(tier: UnitPricingTierDto) {
    setEditingTierId(tier.id);
    setTierModelId(String(tier.unitModelId));
    setTierBranchId(tier.branchId ? String(tier.branchId) : "");
    setTierLabel(tier.label);
    setTierHours(String(tier.durationHours));
    setTierPrice(String(tier.price));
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
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <form
            onSubmit={handleAddCategory}
            className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]"
          >
            <h2 className="text-sm font-semibold">Tambah Kategori</h2>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={catName}
                onChange={(event) => setCatName(event.target.value)}
                placeholder="Mis. Android Flagship"
                className="flex-1 rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
              <Button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#007aff] px-3.5 py-2 text-xs font-medium text-white dark:bg-[#0a84ff]"
              >
                Simpan
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {categories.map((cat) => (
                <span
                  key={cat.id}
                  className="rounded-lg border border-zinc-200 px-2 py-0.5 dark:border-zinc-700"
                >
                  {cat.name}
                </span>
              ))}
            </div>
          </form>

          <form
            onSubmit={handleSaveModel}
            className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {editingModelId ? "Edit Model HP" : "Tambah Model HP"}
              </h2>
              {editingModelId && (
                <Button
                  type="button"
                  onPress={() => {
                    setEditingModelId(null);
                    setBrand("");
                    setModelName("");
                    setStorageSpec("");
                    setColorDefault("");
                  }}
                  className="cursor-pointer text-xs text-[#007aff] dark:text-[#0a84ff]"
                >
                  Batal
                </Button>
              )}
            </div>
            <select
              required
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={brand}
                onChange={(event) => setBrand(event.target.value)}
                placeholder="Merek (Apple)"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
              <input
                type="text"
                required
                value={storageSpec}
                onChange={(event) => setStorageSpec(event.target.value)}
                placeholder="Storage (256 GB)"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <input
              type="text"
              required
              value={modelName}
              onChange={(event) => setModelName(event.target.value)}
              placeholder="Nama Model (iPhone 15 Pro Max)"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
            <input
              type="text"
              required
              value={colorDefault}
              onChange={(event) => setColorDefault(event.target.value)}
              placeholder="Warna Bawaan"
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
            <Button
              type="submit"
              className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white dark:bg-[#0a84ff]"
            >
              {editingModelId ? "Perbarui Model" : "Tambah Model"}
            </Button>
          </form>

          <form
            onSubmit={handleSaveTier}
            className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-[#1c1c1e]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {editingTierId ? "Edit Paket Harga" : "Tambah Paket Harga"}
              </h2>
              {editingTierId && (
                <Button
                  type="button"
                  onPress={() => {
                    setEditingTierId(null);
                    setTierLabel("");
                    setTierHours("");
                    setTierPrice("");
                  }}
                  className="cursor-pointer text-xs text-[#007aff] dark:text-[#0a84ff]"
                >
                  Batal
                </Button>
              )}
            </div>
            <select
              required
              value={tierModelId}
              onChange={(event) => setTierModelId(event.target.value)}
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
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
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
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
              className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm dark:border-zinc-700 dark:bg-black"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                required
                value={tierHours}
                onChange={(event) => setTierHours(event.target.value)}
                placeholder="Durasi (jam)"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
              <input
                type="number"
                min={1}
                required
                value={tierPrice}
                onChange={(event) => setTierPrice(event.target.value)}
                placeholder="Harga (Rp)"
                className="w-full rounded-xl border border-zinc-300 bg-[#f5f5f7] px-3 py-2 text-sm tabular-nums dark:border-zinc-700 dark:bg-black"
              />
            </div>
            <Button
              type="submit"
              isDisabled={models.length === 0}
              className="w-full cursor-pointer rounded-xl bg-[#007aff] px-4 py-2 text-sm font-medium text-white data-[disabled]:opacity-50 dark:bg-[#0a84ff]"
            >
              {editingTierId ? "Simpan Paket" : "Tambah Paket Harga"}
            </Button>
          </form>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-[#1c1c1e] lg:col-span-2">
          <h2 className="text-sm font-semibold">
            Katalog Model & Tarif Custom ({models.length})
          </h2>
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
                      onPress={() => {
                        setEditingModelId(model.id);
                        setCategoryId(String(model.categoryId));
                        setBrand(model.brand);
                        setModelName(model.name);
                        setStorageSpec(model.storageSpec);
                        setColorDefault(model.colorDefault);
                      }}
                      className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium dark:border-zinc-700"
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      onPress={() => handleDeleteModel(model.id)}
                      className="cursor-pointer rounded-lg border border-zinc-300 px-2.5 py-1 text-xs text-red-600 dark:border-zinc-700 dark:text-red-400"
                    >
                      Hapus
                    </Button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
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
                          onPress={() => startEditTier(tier)}
                          className="cursor-pointer text-[#007aff] dark:text-[#0a84ff]"
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          onPress={() => handleDeleteTier(tier.id)}
                          className="cursor-pointer text-red-600 dark:text-red-400"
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
        </div>
      </div>
    </div>
  );
}
