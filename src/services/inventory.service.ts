import "server-only";
import { asc, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  branchLocations,
  branches,
  financialTransactions,
  orderItems,
  orders,
  unitCategories,
  unitMaintenances,
  unitModels,
  unitPricingTiers,
  units,
} from "@/db/schema";
import { assertNonEmpty, assertPhone08, assertPositiveInt } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";

export interface InventoryActor {
  userId: number;
  displayName: string;
}

const VALID_UNIT_STATUSES = new Set(["available", "maintenance", "retired"]);

function parseCoordinate(value: unknown, label: string): string | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`${label} harus berupa angka desimal yang valid.`);
  }
  return num.toFixed(7);
}

function parseOptionalText(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  return value.trim();
}

function parseOptionalPositiveInt(value: unknown, label: string): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  return assertPositiveInt(value, label);
}

function parseOptionalBatteryHealth(value: unknown): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
    throw new Error("Battery health harus antara 1 sampai 100.");
  }
  return parsed;
}

function parseDateTime(value: unknown, label: string): Date {
  const raw = assertNonEmpty(value, label);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} tidak valid.`);
  }
  return date;
}

export async function getUnitsOverviewData(
  allowedBranchIds?: number[] | null
) {
  const scopedIds = Array.isArray(allowedBranchIds) ? allowedBranchIds : null;
  const emptyScope = scopedIds !== null && scopedIds.length === 0;

  const [
    branchRows,
    categoryRows,
    modelRows,
    tierRows,
    unitRows,
    maintenanceRows,
    unitCounts,
    orderCounts,
    financeCounts,
  ] = await Promise.all([
    emptyScope
      ? Promise.resolve([])
      : db.query.branches.findMany({
          where: scopedIds ? inArray(branches.id, scopedIds) : undefined,
          with: { location: true },
          orderBy: [asc(branches.id)],
        }),
    db.select().from(unitCategories).orderBy(asc(unitCategories.sortOrder)),
    db.query.unitModels.findMany({
      with: { category: true, pricingTiers: true },
      orderBy: [asc(unitModels.brand), asc(unitModels.name)],
    }),
    db
      .select()
      .from(unitPricingTiers)
      .orderBy(asc(unitPricingTiers.unitModelId), asc(unitPricingTiers.durationHours)),
    emptyScope
      ? Promise.resolve([])
      : db.query.units.findMany({
          where: scopedIds ? inArray(units.branchId, scopedIds) : undefined,
          with: {
            branch: true,
            unitModel: { with: { category: true } },
          },
          orderBy: [asc(units.unitCode)],
        }),
    db.query.unitMaintenances.findMany({
      with: {
        unit: { with: { branch: true, unitModel: true } },
      },
      orderBy: [desc(unitMaintenances.startAt)],
    }),
    db
      .select({ branchId: units.branchId, total: count() })
      .from(units)
      .groupBy(units.branchId),
    db
      .select({ branchId: orders.branchId, total: count() })
      .from(orders)
      .groupBy(orders.branchId),
    db
      .select({ branchId: financialTransactions.branchId, total: count() })
      .from(financialTransactions)
      .groupBy(financialTransactions.branchId),
  ]);

  const scopedSet = scopedIds ? new Set(scopedIds) : null;
  const scopedTiers = scopedSet
    ? tierRows.filter(
        (tier) => tier.branchId === null || scopedSet.has(tier.branchId)
      )
    : tierRows;
  const scopedMaintenances = scopedSet
    ? maintenanceRows.filter((item) => scopedSet.has(item.unit.branchId))
    : maintenanceRows;

  const unitCountMap = new Map(unitCounts.map((r) => [r.branchId, Number(r.total)]));
  const orderCountMap = new Map(orderCounts.map((r) => [r.branchId, Number(r.total)]));
  const financeCountMap = new Map(
    financeCounts.map((r) => [r.branchId, Number(r.total)])
  );

  return {
    branches: branchRows.map((branch) => ({
      ...branch,
      usage: {
        unitCount: unitCountMap.get(branch.id) ?? 0,
        orderCount: orderCountMap.get(branch.id) ?? 0,
        financeCount: financeCountMap.get(branch.id) ?? 0,
      },
    })),
    categories: categoryRows,
    models: modelRows,
    tiers: scopedTiers,
    units: unitRows,
    maintenances: scopedMaintenances,
  };
}

export async function createBranch(
  body: Record<string, unknown>,
  actor: InventoryActor
): Promise<number> {
  const code = assertNonEmpty(body.code, "Kode cabang").toUpperCase();
  const name = assertNonEmpty(body.name, "Nama cabang");
  const phone = assertPhone08(body.phone, "Nomor telepon cabang");
  const address = assertNonEmpty(body.address, "Alamat cabang");
  const city = assertNonEmpty(body.city, "Kota");
  const mapsUrl = assertNonEmpty(body.mapsUrl, "Link Google Maps");
  const operatingHours = assertNonEmpty(body.operatingHours, "Jam operasional");
  const pickupNotes = assertNonEmpty(body.pickupNotes, "Catatan pengambilan");
  const latitude = parseCoordinate(body.latitude, "Latitude");
  const longitude = parseCoordinate(body.longitude, "Longitude");
  const now = new Date();

  const branchId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(branches)
      .values({
        code,
        name,
        phone,
        isActive: body.isActive !== false,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    await tx.insert(branchLocations).values({
      branchId: inserted.id,
      address,
      city,
      mapsUrl,
      latitude,
      longitude,
      operatingHoursJson: JSON.stringify({ jadwal: operatingHours }),
      pickupNotes,
      updatedAt: now,
    });

    return inserted.id;
  });

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "units",
    action: "branch.created",
    entityType: "branch",
    entityId: code,
    entityLabel: `${code} — ${name}`,
    entityHref: "/units",
    summary: `Menambahkan cabang baru ${name} (${code})`,
  });

  return branchId;
}

export async function updateBranch(
  body: Record<string, unknown>,
  actor: InventoryActor
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID cabang");
  const [existing] = await db
    .select({ id: branches.id, code: branches.code, name: branches.name })
    .from(branches)
    .where(eq(branches.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Cabang tidak ditemukan.");
  }

  if (body.toggleOnly === true) {
    const nextActive = Boolean(body.isActive);
    await db
      .update(branches)
      .set({ isActive: nextActive, updatedAt: new Date() })
      .where(eq(branches.id, id));

    await recordActivity({
      actorType: "admin",
      actorUserId: actor.userId,
      actorName: actor.displayName,
      module: "units",
      action: "branch.toggled",
      entityType: "branch",
      entityId: existing.code,
      entityLabel: `${existing.code} — ${existing.name}`,
      entityHref: "/units",
      summary: `${nextActive ? "Mengaktifkan" : "Menonaktifkan"} cabang ${existing.name}`,
    });
    return;
  }

  const code = assertNonEmpty(body.code, "Kode cabang").toUpperCase();
  const name = assertNonEmpty(body.name, "Nama cabang");
  const phone = assertPhone08(body.phone, "Nomor telepon cabang");
  const address = assertNonEmpty(body.address, "Alamat cabang");
  const city = assertNonEmpty(body.city, "Kota");
  const mapsUrl = assertNonEmpty(body.mapsUrl, "Link Google Maps");
  const operatingHours = assertNonEmpty(body.operatingHours, "Jam operasional");
  const pickupNotes = assertNonEmpty(body.pickupNotes, "Catatan pengambilan");
  const latitude = parseCoordinate(body.latitude, "Latitude");
  const longitude = parseCoordinate(body.longitude, "Longitude");
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(branches)
      .set({
        code,
        name,
        phone,
        isActive: Boolean(body.isActive),
        updatedAt: now,
      })
      .where(eq(branches.id, id));

    const [existingLoc] = await tx
      .select({ id: branchLocations.id })
      .from(branchLocations)
      .where(eq(branchLocations.branchId, id))
      .limit(1);

    if (existingLoc) {
      await tx
        .update(branchLocations)
        .set({
          address,
          city,
          mapsUrl,
          latitude,
          longitude,
          operatingHoursJson: JSON.stringify({ jadwal: operatingHours }),
          pickupNotes,
          updatedAt: now,
        })
        .where(eq(branchLocations.id, existingLoc.id));
    } else {
      await tx.insert(branchLocations).values({
        branchId: id,
        address,
        city,
        mapsUrl,
        latitude,
        longitude,
        operatingHoursJson: JSON.stringify({ jadwal: operatingHours }),
        pickupNotes,
        updatedAt: now,
      });
    }
  });

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "units",
    action: "branch.updated",
    entityType: "branch",
    entityId: code,
    entityLabel: `${code} — ${name}`,
    entityHref: "/units",
    summary: `Memperbarui data cabang ${name} (${code})`,
  });
}

export async function deleteBranch(
  rawId: unknown,
  actor: InventoryActor
): Promise<void> {
  const id = assertPositiveInt(rawId, "ID cabang");
  const [branch] = await db
    .select({ id: branches.id, code: branches.code, name: branches.name })
    .from(branches)
    .where(eq(branches.id, id))
    .limit(1);

  if (!branch) {
    throw new Error("Cabang tidak ditemukan.");
  }

  const [[unitRef], [orderRef], [financeRef]] = await Promise.all([
    db.select({ total: count() }).from(units).where(eq(units.branchId, id)),
    db.select({ total: count() }).from(orders).where(eq(orders.branchId, id)),
    db
      .select({ total: count() })
      .from(financialTransactions)
      .where(eq(financialTransactions.branchId, id)),
  ]);

  const blockers: string[] = [];
  const uCount = Number(unitRef?.total ?? 0);
  const oCount = Number(orderRef?.total ?? 0);
  const fCount = Number(financeRef?.total ?? 0);

  if (uCount > 0) blockers.push(`${uCount} unit`);
  if (oCount > 0) blockers.push(`${oCount} transaksi`);
  if (fCount > 0) blockers.push(`${fCount} catatan keuangan`);

  if (blockers.length > 0) {
    throw new Error(
      `Cabang "${branch.name}" tidak dapat dihapus karena masih terhubung dengan ${blockers.join(", ")}. Nonaktifkan cabang ini atau pindahkan data terkait terlebih dahulu.`
    );
  }

  await db.delete(branches).where(eq(branches.id, id));

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "units",
    action: "branch.deleted",
    entityType: "branch",
    entityId: branch.code,
    entityLabel: `${branch.code} — ${branch.name}`,
    entityHref: "/units",
    summary: `Menghapus cabang ${branch.name} (${branch.code})`,
  });
}

export async function createUnitCategory(
  body: Record<string, unknown>
): Promise<number> {
  const name = assertNonEmpty(body.name, "Nama kategori");
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) {
    throw new Error("Nama kategori tidak menghasilkan slug yang valid.");
  }
  const sortOrder = Number(body.sortOrder ?? 0);
  if (!Number.isInteger(sortOrder) || sortOrder < 0) {
    throw new Error("Urutan kategori harus bilangan bulat >= 0.");
  }

  const [inserted] = await db
    .insert(unitCategories)
    .values({
      name,
      slug,
      sortOrder,
      createdAt: new Date(),
    })
    .$returningId();

  return inserted.id;
}

export async function deleteUnitCategory(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID kategori");
  const [[category], [modelRef]] = await Promise.all([
    db
      .select({ name: unitCategories.name })
      .from(unitCategories)
      .where(eq(unitCategories.id, id))
      .limit(1),
    db
      .select({ total: count() })
      .from(unitModels)
      .where(eq(unitModels.categoryId, id)),
  ]);

  if (!category) {
    throw new Error("Kategori unit tidak ditemukan.");
  }

  const mCount = Number(modelRef?.total ?? 0);
  if (mCount > 0) {
    throw new Error(
      `Kategori "${category.name}" tidak dapat dihapus karena masih digunakan oleh ${mCount} model unit.`
    );
  }

  await db.delete(unitCategories).where(eq(unitCategories.id, id));
}

export async function createUnitModel(
  body: Record<string, unknown>
): Promise<number> {
  const categoryId = assertPositiveInt(body.categoryId, "Kategori");
  const brand = assertNonEmpty(body.brand, "Merek");
  const name = assertNonEmpty(body.name, "Nama model");
  const storageSpec = assertNonEmpty(body.storageSpec, "Kapasitas penyimpanan");
  const colorDefault = assertNonEmpty(body.colorDefault, "Warna bawaan");
  const photoUrl = parseOptionalText(body.photoUrl);
  const now = new Date();

  const [inserted] = await db
    .insert(unitModels)
    .values({
      categoryId,
      brand,
      name,
      storageSpec,
      colorDefault,
      photoUrl,
      isActive: body.isActive !== false,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  return inserted.id;
}

export async function updateUnitModel(
  body: Record<string, unknown>
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID model");
  const categoryId = assertPositiveInt(body.categoryId, "Kategori");
  const brand = assertNonEmpty(body.brand, "Merek");
  const name = assertNonEmpty(body.name, "Nama model");
  const storageSpec = assertNonEmpty(body.storageSpec, "Kapasitas penyimpanan");
  const colorDefault = assertNonEmpty(body.colorDefault, "Warna bawaan");
  const photoUrl = parseOptionalText(body.photoUrl);

  await db
    .update(unitModels)
    .set({
      categoryId,
      brand,
      name,
      storageSpec,
      colorDefault,
      photoUrl,
      isActive: Boolean(body.isActive),
      updatedAt: new Date(),
    })
    .where(eq(unitModels.id, id));
}

export async function deleteUnitModel(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID model");
  const [[model], [unitRef]] = await Promise.all([
    db
      .select({ name: unitModels.name })
      .from(unitModels)
      .where(eq(unitModels.id, id))
      .limit(1),
    db
      .select({ total: count() })
      .from(units)
      .where(eq(units.unitModelId, id)),
  ]);

  if (!model) {
    throw new Error("Model unit tidak ditemukan.");
  }

  const uCount = Number(unitRef?.total ?? 0);
  if (uCount > 0) {
    throw new Error(
      `Model "${model.name}" tidak dapat dihapus karena masih memiliki ${uCount} unit terdaftar.`
    );
  }

  await db.delete(unitModels).where(eq(unitModels.id, id));
}

export async function createUnitPricingTier(
  body: Record<string, unknown>
): Promise<number> {
  const unitModelId = assertPositiveInt(body.unitModelId, "Model unit");
  const branchId = parseOptionalPositiveInt(body.branchId, "Cabang tier harga");
  const label = assertNonEmpty(body.label, "Label durasi");
  const durationHours = assertPositiveInt(body.durationHours, "Durasi (jam)");
  const price = assertPositiveInt(body.price, "Harga sewa");

  const [inserted] = await db
    .insert(unitPricingTiers)
    .values({
      unitModelId,
      branchId,
      label,
      durationHours,
      price,
      isActive: body.isActive !== false,
      createdAt: new Date(),
    })
    .$returningId();

  return inserted.id;
}

export async function updateUnitPricingTier(
  body: Record<string, unknown>
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID paket harga");
  const branchId = parseOptionalPositiveInt(body.branchId, "Cabang tier harga");
  const label = assertNonEmpty(body.label, "Label durasi");
  const durationHours = assertPositiveInt(body.durationHours, "Durasi (jam)");
  const price = assertPositiveInt(body.price, "Harga sewa");

  await db
    .update(unitPricingTiers)
    .set({
      branchId,
      label,
      durationHours,
      price,
      isActive: Boolean(body.isActive),
    })
    .where(eq(unitPricingTiers.id, id));
}

export async function deleteUnitPricingTier(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID paket harga");
  await db.delete(unitPricingTiers).where(eq(unitPricingTiers.id, id));
}

export async function createUnit(
  body: Record<string, unknown>,
  actor: InventoryActor
): Promise<number> {
  const branchId = assertPositiveInt(body.branchId, "Cabang");
  const unitModelId = assertPositiveInt(body.unitModelId, "Model unit");
  const unitCode = assertNonEmpty(body.unitCode, "Kode unit").toUpperCase();
  const color = assertNonEmpty(body.color, "Warna unit");
  const operationalStatus = assertNonEmpty(
    body.operationalStatus,
    "Status operasional"
  ) as "available" | "maintenance" | "retired";

  if (!VALID_UNIT_STATUSES.has(operationalStatus)) {
    throw new Error("Status operasional tidak valid.");
  }

  const now = new Date();
  const [inserted] = await db
    .insert(units)
    .values({
      branchId,
      unitModelId,
      unitCode,
      imei: parseOptionalText(body.imei),
      serialNumber: parseOptionalText(body.serialNumber),
      color,
      batteryHealth: parseOptionalBatteryHealth(body.batteryHealth),
      conditionNotes: parseOptionalText(body.conditionNotes),
      operationalStatus,
      createdAt: now,
      updatedAt: now,
    })
    .$returningId();

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "units",
    action: "unit.created",
    entityType: "unit",
    entityId: unitCode,
    entityLabel: unitCode,
    entityHref: "/units",
    summary: `Menambahkan unit baru ${unitCode} (${color})`,
  });

  return inserted.id;
}

export async function updateUnit(
  body: Record<string, unknown>,
  actor: InventoryActor
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID unit");
  const branchId = assertPositiveInt(body.branchId, "Cabang");
  const unitModelId = assertPositiveInt(body.unitModelId, "Model unit");
  const unitCode = assertNonEmpty(body.unitCode, "Kode unit").toUpperCase();
  const color = assertNonEmpty(body.color, "Warna unit");
  const operationalStatus = assertNonEmpty(
    body.operationalStatus,
    "Status operasional"
  ) as "available" | "maintenance" | "retired";

  if (!VALID_UNIT_STATUSES.has(operationalStatus)) {
    throw new Error("Status operasional tidak valid.");
  }

  await db
    .update(units)
    .set({
      branchId,
      unitModelId,
      unitCode,
      imei: parseOptionalText(body.imei),
      serialNumber: parseOptionalText(body.serialNumber),
      color,
      batteryHealth: parseOptionalBatteryHealth(body.batteryHealth),
      conditionNotes: parseOptionalText(body.conditionNotes),
      operationalStatus,
      updatedAt: new Date(),
    })
    .where(eq(units.id, id));

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "units",
    action: "unit.updated",
    entityType: "unit",
    entityId: unitCode,
    entityLabel: unitCode,
    entityHref: "/units",
    summary: `Memperbarui unit ${unitCode} (status: ${operationalStatus})`,
  });
}

export async function deleteUnit(
  rawId: unknown,
  actor: InventoryActor
): Promise<void> {
  const id = assertPositiveInt(rawId, "ID unit");
  const [[existing], [orderItemRef]] = await Promise.all([
    db
      .select({ unitCode: units.unitCode })
      .from(units)
      .where(eq(units.id, id))
      .limit(1),
    db
      .select({ total: count() })
      .from(orderItems)
      .where(eq(orderItems.unitId, id)),
  ]);

  if (!existing) {
    throw new Error("Unit tidak ditemukan.");
  }

  const oiCount = Number(orderItemRef?.total ?? 0);
  if (oiCount > 0) {
    throw new Error(
      `Unit "${existing.unitCode}" tidak dapat dihapus karena masih tercatat pada ${oiCount} riwayat transaksi. Ubah status unit menjadi Pensiun (retired) saja.`
    );
  }

  await db.delete(units).where(eq(units.id, id));

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "units",
    action: "unit.deleted",
    entityType: "unit",
    entityId: existing.unitCode,
    entityLabel: existing.unitCode,
    entityHref: "/units",
    summary: `Menghapus unit ${existing.unitCode}`,
  });
}

export async function createUnitMaintenance(
  body: Record<string, unknown>
): Promise<number> {
  const unitId = assertPositiveInt(body.unitId, "Unit");
  const title = assertNonEmpty(body.title, "Judul maintenance");
  const startAt = parseDateTime(body.startAt, "Waktu mulai");
  const endAt = parseDateTime(body.endAt, "Waktu selesai");

  if (endAt <= startAt) {
    throw new Error("Waktu selesai harus setelah waktu mulai.");
  }

  const [inserted] = await db
    .insert(unitMaintenances)
    .values({
      unitId,
      title,
      notes: parseOptionalText(body.notes),
      startAt,
      endAt,
      isResolved: false,
      createdAt: new Date(),
    })
    .$returningId();

  return inserted.id;
}

export async function updateUnitMaintenance(
  body: Record<string, unknown>
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID maintenance");
  await db
    .update(unitMaintenances)
    .set({ isResolved: Boolean(body.isResolved) })
    .where(eq(unitMaintenances.id, id));
}

export async function deleteUnitMaintenance(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID maintenance");
  await db.delete(unitMaintenances).where(eq(unitMaintenances.id, id));
}
