import "server-only";
import { asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  crmLevels,
  crmStatuses,
  customers,
  orders,
  rentalPurposes,
} from "@/db/schema";
import {
  assertCrmStatusCode,
  assertCrmStatusTone,
  buildDefaultProgressiveCrmLevels,
  validateCrmLevelRules,
  type CrmLevelRule,
  type CrmStatusItem,
  type CrmStatusTone,
} from "@/lib/crm-level";
import {
  assertRentalPurposeCode,
  type RentalPurposeItem,
} from "@/lib/rental-purpose";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";

export async function listCrmStatuses(
  includeInactive = true
): Promise<CrmStatusItem[]> {
  const rows = includeInactive
    ? await db
        .select()
        .from(crmStatuses)
        .orderBy(asc(crmStatuses.sortOrder), asc(crmStatuses.id))
    : await db
        .select()
        .from(crmStatuses)
        .where(eq(crmStatuses.isActive, true))
        .orderBy(asc(crmStatuses.sortOrder), asc(crmStatuses.id));

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    label: row.label,
    colorTone: row.colorTone as CrmStatusTone,
    blocksBooking: row.blocksBooking,
    isDefault: row.isDefault,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  }));
}

export async function listCrmLevels(): Promise<
  Array<CrmLevelRule & { id: number }>
> {
  const rows = await db
    .select()
    .from(crmLevels)
    .orderBy(asc(crmLevels.levelNumber));

  return rows.map((row) => ({
    id: row.id,
    levelNumber: row.levelNumber,
    name: row.name,
    minSpent: row.minSpent,
    maxSpent: row.maxSpent,
    isActive: row.isActive,
  }));
}

export async function getDefaultCrmStatusCode(): Promise<string> {
  const [defaultRow] = await db
    .select({ code: crmStatuses.code })
    .from(crmStatuses)
    .where(eq(crmStatuses.isDefault, true))
    .limit(1);

  if (defaultRow) {
    return defaultRow.code;
  }

  const [firstActive] = await db
    .select({ code: crmStatuses.code })
    .from(crmStatuses)
    .where(eq(crmStatuses.isActive, true))
    .orderBy(asc(crmStatuses.sortOrder), asc(crmStatuses.id))
    .limit(1);

  if (!firstActive) {
    throw new Error("Belum ada Status CRM aktif di database.");
  }
  return firstActive.code;
}

export async function assertValidCrmStatusCode(raw: unknown): Promise<string> {
  const code = assertCrmStatusCode(raw);
  const [found] = await db
    .select({ code: crmStatuses.code, isActive: crmStatuses.isActive })
    .from(crmStatuses)
    .where(eq(crmStatuses.code, code))
    .limit(1);

  if (!found || !found.isActive) {
    throw new Error(`Status CRM "${code}" tidak ditemukan atau nonaktif.`);
  }
  return found.code;
}

export async function createCrmStatus(input: {
  code: unknown;
  label: unknown;
  colorTone: unknown;
  blocksBooking?: boolean;
  isDefault?: boolean;
  sortOrder?: number;
}): Promise<void> {
  const code = assertCrmStatusCode(input.code);
  const label = assertNonEmpty(input.label, "Label status CRM");
  const colorTone = assertCrmStatusTone(input.colorTone);
  const blocksBooking = Boolean(input.blocksBooking);
  const isDefault = Boolean(input.isDefault);
  const sortOrder =
    typeof input.sortOrder === "number" && Number.isInteger(input.sortOrder)
      ? input.sortOrder
      : 10;

  const now = new Date();
  await db.transaction(async (tx) => {
    if (isDefault) {
      await tx
        .update(crmStatuses)
        .set({ isDefault: false, updatedAt: now });
    }
    await tx.insert(crmStatuses).values({
      code,
      label,
      colorTone,
      blocksBooking,
      isDefault,
      sortOrder,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
  });
}

export async function updateCrmStatus(input: {
  id: unknown;
  label: unknown;
  colorTone: unknown;
  blocksBooking: boolean;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}): Promise<void> {
  const id = assertPositiveInt(input.id, "ID status CRM");
  const label = assertNonEmpty(input.label, "Label status CRM");
  const colorTone = assertCrmStatusTone(input.colorTone);
  const sortOrder = Number.isInteger(input.sortOrder) ? input.sortOrder : 0;

  const [existing] = await db
    .select()
    .from(crmStatuses)
    .where(eq(crmStatuses.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Status CRM tidak ditemukan.");
  }
  if (input.isDefault && !input.isActive) {
    throw new Error("Status CRM default wajib berstatus aktif.");
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    if (input.isDefault) {
      await tx
        .update(crmStatuses)
        .set({ isDefault: false, updatedAt: now })
        .where(ne(crmStatuses.id, id));
    }
    await tx
      .update(crmStatuses)
      .set({
        label,
        colorTone,
        blocksBooking: Boolean(input.blocksBooking),
        isDefault: Boolean(input.isDefault),
        isActive: Boolean(input.isActive),
        sortOrder,
        updatedAt: now,
      })
      .where(eq(crmStatuses.id, id));
  });
}

export async function deleteCrmStatus(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID status CRM");
  const [existing] = await db
    .select()
    .from(crmStatuses)
    .where(eq(crmStatuses.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Status CRM tidak ditemukan.");
  }
  if (existing.isDefault) {
    throw new Error("Status CRM default tidak dapat dihapus.");
  }

  const [inUse] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.status, existing.code))
    .limit(1);

  if (inUse) {
    throw new Error(
      "Status CRM masih digunakan oleh penyewa. Ubah status penyewa terkait terlebih dahulu."
    );
  }

  await db.delete(crmStatuses).where(eq(crmStatuses.id, id));
}

export async function upsertCrmLevel(input: {
  levelNumber: number;
  name: string;
  minSpent: number;
  maxSpent: number | null;
  isActive: boolean;
}): Promise<void> {
  const existing = await listCrmLevels();
  const nextList = existing
    .filter((item) => item.levelNumber !== input.levelNumber)
    .map((item) => ({
      levelNumber: item.levelNumber,
      name: item.name,
      minSpent: item.minSpent,
      maxSpent: item.maxSpent,
      isActive: item.isActive,
    }));

  nextList.push({
    levelNumber: input.levelNumber,
    name: input.name,
    minSpent: input.minSpent,
    maxSpent: input.maxSpent,
    isActive: input.isActive,
  });

  const validated = validateCrmLevelRules(nextList);
  const target = validated.find(
    (item) => item.levelNumber === input.levelNumber
  );
  if (!target) {
    throw new Error("Gagal memvalidasi level CRM.");
  }

  const now = new Date();
  await db
    .insert(crmLevels)
    .values({
      levelNumber: target.levelNumber,
      name: target.name,
      minSpent: target.minSpent,
      maxSpent: target.maxSpent,
      isActive: target.isActive,
      updatedAt: now,
    })
    .onDuplicateKeyUpdate({
      set: {
        name: target.name,
        minSpent: target.minSpent,
        maxSpent: target.maxSpent,
        isActive: target.isActive,
        updatedAt: now,
      },
    });
}

export async function deleteCrmLevel(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID level CRM");
  await db.delete(crmLevels).where(eq(crmLevels.id, id));
}

export async function resetProgressiveCrmLevels(maxLevel: number): Promise<void> {
  const generated = validateCrmLevelRules(
    buildDefaultProgressiveCrmLevels(maxLevel)
  );
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.delete(crmLevels);
    await tx.insert(crmLevels).values(
      generated.map((item) => ({
        levelNumber: item.levelNumber,
        name: item.name,
        minSpent: item.minSpent,
        maxSpent: item.maxSpent,
        isActive: item.isActive,
        updatedAt: now,
      }))
    );
  });
}

export async function listRentalPurposes(
  includeInactive = true
): Promise<RentalPurposeItem[]> {
  const rows = includeInactive
    ? await db
        .select()
        .from(rentalPurposes)
        .orderBy(asc(rentalPurposes.sortOrder), asc(rentalPurposes.id))
    : await db
        .select()
        .from(rentalPurposes)
        .where(eq(rentalPurposes.isActive, true))
        .orderBy(asc(rentalPurposes.sortOrder), asc(rentalPurposes.id));

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    label: row.label,
    colorTone: row.colorTone as CrmStatusTone,
    aiHint: row.aiHint,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  }));
}

export async function assertValidRentalPurposeCode(
  raw: unknown
): Promise<string | null> {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return null;
  }
  const code = assertRentalPurposeCode(raw);
  const [found] = await db
    .select({ code: rentalPurposes.code, isActive: rentalPurposes.isActive })
    .from(rentalPurposes)
    .where(eq(rentalPurposes.code, code))
    .limit(1);

  if (!found || !found.isActive) {
    throw new Error(`Tujuan sewa "${code}" tidak ditemukan atau nonaktif.`);
  }
  return found.code;
}

export async function createRentalPurpose(input: {
  code: unknown;
  label: unknown;
  colorTone: unknown;
  aiHint?: unknown;
  sortOrder?: number;
}): Promise<void> {
  const code = assertRentalPurposeCode(input.code);
  const label = assertNonEmpty(input.label, "Label tujuan sewa");
  const colorTone = assertCrmStatusTone(input.colorTone);
  const aiHint =
    typeof input.aiHint === "string" && input.aiHint.trim().length > 0
      ? input.aiHint.trim()
      : null;
  const sortOrder =
    typeof input.sortOrder === "number" && Number.isInteger(input.sortOrder)
      ? input.sortOrder
      : 10;

  const now = new Date();
  await db.insert(rentalPurposes).values({
    code,
    label,
    colorTone,
    aiHint,
    sortOrder,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateRentalPurpose(input: {
  id: unknown;
  label: unknown;
  colorTone: unknown;
  aiHint?: unknown;
  isActive: boolean;
  sortOrder: number;
}): Promise<void> {
  const id = assertPositiveInt(input.id, "ID tujuan sewa");
  const label = assertNonEmpty(input.label, "Label tujuan sewa");
  const colorTone = assertCrmStatusTone(input.colorTone);
  const aiHint =
    typeof input.aiHint === "string" && input.aiHint.trim().length > 0
      ? input.aiHint.trim()
      : null;
  const sortOrder = Number.isInteger(input.sortOrder) ? input.sortOrder : 0;

  const [existing] = await db
    .select({ id: rentalPurposes.id })
    .from(rentalPurposes)
    .where(eq(rentalPurposes.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Tujuan sewa tidak ditemukan.");
  }

  await db
    .update(rentalPurposes)
    .set({
      label,
      colorTone,
      aiHint,
      isActive: Boolean(input.isActive),
      sortOrder,
      updatedAt: new Date(),
    })
    .where(eq(rentalPurposes.id, id));
}

export async function deleteRentalPurpose(rawId: unknown): Promise<void> {
  const id = assertPositiveInt(rawId, "ID tujuan sewa");
  const [existing] = await db
    .select({ id: rentalPurposes.id, code: rentalPurposes.code })
    .from(rentalPurposes)
    .where(eq(rentalPurposes.id, id))
    .limit(1);

  if (!existing) {
    throw new Error("Tujuan sewa tidak ditemukan.");
  }

  const [[usedByOrder], [usedByCustomer]] = await Promise.all([
    db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.rentalPurposeCode, existing.code))
      .limit(1),
    db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.primaryPurposeCode, existing.code))
      .limit(1),
  ]);

  if (usedByOrder || usedByCustomer) {
    throw new Error(
      "Tujuan sewa masih digunakan pada transaksi atau profil penyewa. Nonaktifkan saja jika tidak ingin ditampilkan lagi."
    );
  }

  await db.delete(rentalPurposes).where(eq(rentalPurposes.id, id));
}
