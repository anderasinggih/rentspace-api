import "server-only";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  branches,
  orders,
  promoScopes,
  promoUsages,
  promos,
  unitModels,
} from "@/db/schema";
import { assertNonEmpty, assertPositiveInt } from "@/lib/validation";
import { recordActivity } from "@/services/activity.service";

export interface PromoActor {
  userId: number;
  displayName: string;
}

function parseNonNegativeInt(value: unknown, label: string): number {
  const parsed = Number.parseInt(String(value ?? "0"), 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${label} harus berupa bilangan bulat >= 0.`);
  }
  return parsed;
}

function parseOptionalPositiveInt(
  value: unknown,
  label: string
): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  return assertPositiveInt(value, label);
}

function parseDateTime(value: unknown, label: string): Date {
  const raw = assertNonEmpty(value, label);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${label} tidak valid.`);
  }
  return date;
}

function parseScopes(raw: unknown): Array<{
  branchId: number | null;
  unitModelId: number | null;
}> {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((item) => {
      const record = item as Record<string, unknown>;
      return {
        branchId: parseOptionalPositiveInt(record.branchId, "Cabang promo"),
        unitModelId: parseOptionalPositiveInt(record.unitModelId, "Model promo"),
      };
    })
    .filter((scope) => scope.branchId !== null || scope.unitModelId !== null);
}

function parsePromoPayload(body: Record<string, unknown>) {
  const code = assertNonEmpty(body.code, "Kode promo")
    .toUpperCase()
    .replace(/\s+/g, "");
  const name = assertNonEmpty(body.name, "Nama promo");
  const discountType = assertNonEmpty(body.discountType, "Tipe diskon") as
    | "percent"
    | "fixed";
  if (discountType !== "percent" && discountType !== "fixed") {
    throw new Error("Tipe diskon harus 'percent' atau 'fixed'.");
  }
  const discountValue = assertPositiveInt(body.discountValue, "Nilai diskon");
  if (discountType === "percent" && discountValue > 100) {
    throw new Error("Diskon persentase maksimal 100%.");
  }

  const minOrderAmount = parseNonNegativeInt(
    body.minOrderAmount,
    "Minimal transaksi"
  );
  const minDurationHours = parseNonNegativeInt(
    body.minDurationHours,
    "Minimal durasi"
  );
  const maxDiscountAmount = parseOptionalPositiveInt(
    body.maxDiscountAmount,
    "Maksimal potongan"
  );
  const usageLimit = parseOptionalPositiveInt(body.usageLimit, "Batas kuota");
  const startsAt = parseDateTime(body.startsAt, "Tanggal mulai");
  const endsAt = parseDateTime(body.endsAt, "Tanggal berakhir");

  if (endsAt <= startsAt) {
    throw new Error("Tanggal berakhir promo harus setelah tanggal mulai.");
  }

  return {
    code,
    name,
    discountType,
    discountValue,
    minOrderAmount,
    minDurationHours,
    maxDiscountAmount,
    usageLimit,
    startsAt,
    endsAt,
    scopes: parseScopes(body.scopes),
  };
}

export async function getPromosOverviewData() {
  const [rawPromos, scopeRows, usageStats, branchRows, modelRows] =
    await Promise.all([
      db.select().from(promos).orderBy(desc(promos.id)),
      db.select().from(promoScopes),
      db
        .select({
          promoId: promoUsages.promoId,
          totalDiscountGiven: sql<number>`coalesce(sum(${promoUsages.discountAmount}), 0)`,
          usageRowsCount: sql<number>`count(*)`,
        })
        .from(promoUsages)
        .groupBy(promoUsages.promoId),
      db.select().from(branches).orderBy(asc(branches.id)),
      db
        .select()
        .from(unitModels)
        .orderBy(asc(unitModels.brand), asc(unitModels.name)),
    ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, b]));
  const modelMap = new Map(modelRows.map((m) => [m.id, m]));
  const scopesByPromo = new Map<
    number,
    Array<
      typeof promoScopes.$inferSelect & {
        branch: (typeof branchRows)[number] | null;
        unitModel: (typeof modelRows)[number] | null;
      }
    >
  >();
  for (const s of scopeRows) {
    const list = scopesByPromo.get(s.promoId) ?? [];
    list.push({
      ...s,
      branch: s.branchId ? (branchMap.get(s.branchId) ?? null) : null,
      unitModel: s.unitModelId ? (modelMap.get(s.unitModelId) ?? null) : null,
    });
    scopesByPromo.set(s.promoId, list);
  }
  const promoRows = rawPromos.map((p) => ({
    ...p,
    scopes: scopesByPromo.get(p.id) ?? [],
  }));

  const usageMap = new Map(
    usageStats.map((row) => [
      row.promoId,
      {
        totalDiscountGiven: Number(row.totalDiscountGiven),
        usageRowsCount: Number(row.usageRowsCount),
      },
    ])
  );

  return {
    promos: promoRows.map((promo) => ({
      ...promo,
      totalDiscountGiven: usageMap.get(promo.id)?.totalDiscountGiven ?? 0,
      hasHistoricalUsage:
        promo.usageCount > 0 ||
        (usageMap.get(promo.id)?.usageRowsCount ?? 0) > 0,
    })),
    branches: branchRows,
    models: modelRows,
  };
}

export async function createPromo(
  body: Record<string, unknown>,
  actor: PromoActor
): Promise<number> {
  const payload = parsePromoPayload(body);
  const now = new Date();

  const promoId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(promos)
      .values({
        code: payload.code,
        name: payload.name,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        minOrderAmount: payload.minOrderAmount,
        minDurationHours: payload.minDurationHours,
        maxDiscountAmount: payload.maxDiscountAmount,
        usageLimit: payload.usageLimit,
        usageCount: 0,
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        isActive: body.isActive !== false,
        createdAt: now,
        updatedAt: now,
      })
      .$returningId();

    if (payload.scopes.length > 0) {
      await tx.insert(promoScopes).values(
        payload.scopes.map((scope) => ({
          promoId: inserted.id,
          branchId: scope.branchId,
          unitModelId: scope.unitModelId,
        }))
      );
    }

    return inserted.id;
  });

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "promos",
    action: "promo.created",
    entityType: "promo",
    entityId: payload.code,
    entityLabel: `${payload.code} — ${payload.name}`,
    entityHref: "/promos",
    summary: `Membuat promo baru ${payload.code} (${payload.name})`,
  });

  return promoId;
}

export async function updatePromo(
  body: Record<string, unknown>,
  actor: PromoActor
): Promise<void> {
  const id = assertPositiveInt(body.id, "ID promo");
  const payload = parsePromoPayload(body);

  await db.transaction(async (tx) => {
    await tx
      .update(promos)
      .set({
        code: payload.code,
        name: payload.name,
        discountType: payload.discountType,
        discountValue: payload.discountValue,
        minOrderAmount: payload.minOrderAmount,
        minDurationHours: payload.minDurationHours,
        maxDiscountAmount: payload.maxDiscountAmount,
        usageLimit: payload.usageLimit,
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        isActive: Boolean(body.isActive),
        updatedAt: new Date(),
      })
      .where(eq(promos.id, id));

    await tx.delete(promoScopes).where(eq(promoScopes.promoId, id));
    if (payload.scopes.length > 0) {
      await tx.insert(promoScopes).values(
        payload.scopes.map((scope) => ({
          promoId: id,
          branchId: scope.branchId,
          unitModelId: scope.unitModelId,
        }))
      );
    }
  });

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "promos",
    action: "promo.updated",
    entityType: "promo",
    entityId: payload.code,
    entityLabel: `${payload.code} — ${payload.name}`,
    entityHref: "/promos",
    summary: `Memperbarui promo ${payload.code} (${payload.name})`,
  });
}

export async function deletePromo(
  rawId: unknown,
  actor: PromoActor
): Promise<void> {
  const id = assertPositiveInt(rawId, "ID promo");
  const [[promo], [usageRef], [orderRef]] = await Promise.all([
    db
      .select({ code: promos.code, name: promos.name })
      .from(promos)
      .where(eq(promos.id, id))
      .limit(1),
    db
      .select({ total: count() })
      .from(promoUsages)
      .where(eq(promoUsages.promoId, id)),
    db.select({ total: count() }).from(orders).where(eq(orders.promoId, id)),
  ]);

  if (!promo) {
    throw new Error("Promo tidak ditemukan.");
  }

  const totalUsed =
    Number(usageRef?.total ?? 0) + Number(orderRef?.total ?? 0);
  if (totalUsed > 0) {
    throw new Error(
      `Promo "${promo.code}" sudah dipakai pada transaksi dan tidak boleh dihapus. Silakan nonaktifkan saja.`
    );
  }

  await db.delete(promos).where(eq(promos.id, id));

  await recordActivity({
    actorType: "admin",
    actorUserId: actor.userId,
    actorName: actor.displayName,
    module: "promos",
    action: "promo.deleted",
    entityType: "promo",
    entityId: promo.code,
    entityLabel: `${promo.code} — ${promo.name}`,
    entityHref: "/promos",
    summary: `Menghapus promo ${promo.code}`,
  });
}
